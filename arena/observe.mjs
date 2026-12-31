import {createRequire} from 'node:module';
import {setTimeout as wait} from 'node:timers/promises';

const endpoint='https://api.futureagi.com';
const names=['investigate','plan','predict','sandbox','test','verify','recommend','evaluate','reset','approval'];
const compact=value=>typeof value==='string'?value.replaceAll('-','').toLowerCase():'';

// The receipt may contain flat spans or a tree. Check exact child IDs, not
// just a successful HTTP response, and never persist the unsanitized receipt.
export function verifiedReceipt(body,{id,project,traceId,rootId,children}){
  const result=body?.result;
  if(body?.status===false||!result?.trace||result.trace.project!==project||
    compact(result.trace.id)!==traceId||!children.length||!Array.isArray(result.observation_spans))return false;
  const rows=[...result.observation_spans],seen=new Set();
  for(const row of rows){
    if(rows.length>100||!row?.observation_span)return false;
    if(Array.isArray(row.children))rows.push(...row.children);
    const span=row.observation_span;
    if(span.id===rootId)continue;
    const expected=children.find(child=>child.spanId===span.id);
    if(!expected||seen.has(span.id)||span.name!==expected.name||span.parent_span_id!==rootId||
       span.project!==project||compact(span.trace)!==traceId||span.span_attributes?.run_id!==id)return false;
    if(expected.forecast&&Object.entries(expected.forecast).some(([key,value])=>span.span_attributes?.[key]!==value))return false;
    seen.add(span.id);
  }
  return seen.size===children.length;
}

async function readFuture(env,path){
  try{
    const response=await fetch(endpoint+path,{redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'x-api-key':env.FI_API_KEY,'x-secret-key':env.FI_SECRET_KEY}});
    if(!response.ok){
      await response.body?.cancel();
      return {status:'HTTP_'+response.status};
    }
    return {body:await response.json(),status:'OK'};
  }catch(error){
    return {status:error?.name==='TimeoutError'?'TIMEOUT':error?.name==='SyntaxError'?'INVALID_RESPONSE':'UNAVAILABLE'};
  }
}

export async function checkProject(env){
  const name=env.FI_PROJECT_NAME;
  if(![name,env.FI_API_KEY,env.FI_SECRET_KEY].every(value=>typeof value==='string'&&value.trim()))
    return {status:'MISSING_CONFIGURATION'};
  const {body,status}=await readFuture(env,'/tracer/project/?name='+encodeURIComponent(name));
  if(status!=='OK')return {status};
  if(body?.status===false||!Array.isArray(body?.result?.projects))return {status:'INVALID_RESPONSE'};
  const projects=body.result.projects.filter(p=>p?.name===name);
  const project=projects[0]?.id;
  if(projects.length!==1||typeof project!=='string'||!project||(env.FI_PROJECT_ID&&env.FI_PROJECT_ID!==project))
    return {status:'PROJECT_MISMATCH'};
  return {project,status:'VERIFIED'};
}

export async function startTrace({id,env}){
  const {FI_PROJECT_NAME:projectName,FI_API_KEY:apiKey,FI_SECRET_KEY:secretKey}=env;
  if(!/^[0-9a-f-]{36}$/.test(id)||!projectName||!apiKey||!secretKey)throw Error('Trace configuration missing');
  // Use the root operator dependencies, never the arena evaluator's transitive SDK.
  const load=createRequire(new URL('../package.json',import.meta.url));
  const {register,ProjectType}=load('@traceai/fi-core');
  const {trace,ROOT_CONTEXT}=createRequire(load.resolve('@traceai/fi-core'))('@opentelemetry/api');
  const {project,status}=await checkProject(env);
  if(!project)throw Error('Future AGI project unverified: '+status);
  const provider=register({projectType:ProjectType.OBSERVE,projectName,endpoint,verbose:false,
    headers:{'x-api-key':apiKey,'x-secret-key':secretKey},setGlobalTracerProvider:false});
  const tracer=provider.getTracer('aftermath-track05');
  const root=tracer.startSpan('aftermath.track05',{attributes:{run_id:id}},ROOT_CONTEXT);
  const {traceId,spanId:rootId}=root.spanContext();
  const parent=trace.setSpan(ROOT_CONTEXT,root),children=[];
  let closed=false,active=false;
  return {
    async step(name,fn){
      if(closed||active||!names.includes(name)||typeof fn!=='function')throw Error('Invalid trace step');
      const span=tracer.startSpan(name,{attributes:{run_id:id,step_index:children.length}},parent);
      children.push({name,spanId:span.spanContext().spanId});
      active=true;
      try{
        const result=await fn();
        if(name==='predict'){
          const metadata={forecast_status:result.status,forecast_provider:result.provider??'none',
            forecast_model:result.model??'none'};
          span.setAttributes(metadata);
          children.at(-1).forecast=metadata;
        }
        span.setStatus({code:1});
        return result;
      }catch(error){
        span.setStatus({code:2});
        root.setStatus({code:2});
        throw error;
      }finally{active=false;span.end()}
    },
    async finish(){
      if(closed||active)throw Error('Invalid trace lifecycle');
      closed=true;
      root.setAttribute('step_count',children.length);
      root.end();
      try{await provider.forceFlush()}finally{await provider.shutdown()}
      const uuid=traceId.replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/,'$1-$2-$3-$4-$5');
      const steps=children.map(child=>child.name);
      for(let attempt=0;attempt<6;attempt++){
        if(attempt)await wait(2500);
        for(const candidate of [uuid,traceId]){
          const path='/tracer/trace/'+candidate+'/?project_id='+encodeURIComponent(project);
          const {body}=await readFuture(env,path);
          if(verifiedReceipt(body,{id,project,traceId,rootId,children}))return {traceId,steps,verified:true};
        }
      }
      return {traceId,steps,verified:false};
    }
  };
}
