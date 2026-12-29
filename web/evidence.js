const digest = '526f71e3cc52d3ee1fd216dc379df114856b1887fe7977cdd41a215a17580286';
async function checked(data,expected) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b=>b.toString(16).padStart(2,'0')).join('')!==expected)
    throw Error('Replay integrity check failed');
  return data;
}
export const checkedReplay=data=>checked(data,digest);
export const checkedInvestigation=data=>checked(data,'2bfb53749f56b1988e5311ed22df9ad223b4a169d102261ad616089a103e0111');
export function evidence(data,record) {
  const dialog = document.querySelector('#proof');
  const panel = dialog.querySelector('article');
  const add = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent=text;
    panel.append(node);
    return node;
  };
  function render(i) {
    const run=data.runs[i];
    panel.replaceChildren();
    add('small','TRAEFIK REPLAY   /   0'+(i+1));
    add('h2','What the probes saw');
    add('p','Health stayed at '+run.outageHealth+'.\nThe read timed out in '+run.outageMs+' ms.\nRedis returned empty ('+run.emptyAfterRestart+').').className='summary';
    const route = add('ol','');
    for (const service of data.nodes) {
      const item=document.createElement('li');
      item.textContent=service.name;
      route.append(item);
    }
    const list=add('dl','');
    for(const [key,value] of [
      ['Baseline GET',run.baseline+'  ·  '+run.baselineMs+' ms'],
      ['Redis offline','Timeout  ·  '+run.outageMs+' ms'],
      ['Health during outage',String(run.outageHealth)],
      ['First GET after restart',run.emptyAfterRestart+'  ·  Empty'],
      ['GET after fresh write',run.recovery+'  ·  '+run.recoveryMs+' ms']
    ]){
      for(const [tag,text] of [['dt',key],['dd',value]]){
        const row=document.createElement(tag);
        row.textContent=text;
        list.append(row);
      }
    }
    add('p','The successful read followed a fresh write. Recovery of the old value was never observed.');
    const details=add('details','');
    const summary=document.createElement('summary');
    summary.textContent='Recorded sources';
    const code=document.createElement('pre');
    code.textContent=[run.startedAt,run.source,'SHA-256 '+run.hash,'Source '+data.sourceCommit,...data.edges.map(edge=>edge.from+' → '+edge.to+'   '+edge.source)].join('\n');
    details.append(summary,code);
    add('small','SEPARATE SANDBOX   /   NGINX');
    add('h2','Keep Redis running');
    const [base,proposed,safe]=record.phases;
    add('p','Stop alone returned '+base.after+'. Adding diagnostics still timed out (curl '+proposed.curlExit+'). Keeping Redis online returned '+safe.before+' before and '+safe.after+' after.');
    add('p',safe.startup.join(' → '));
    add('h3','Future AGI · Recorded trace');
    add('p','Groq predicted '+record.model.predicted+' · '+record.model.status+'. The last call is nested in the prediction span.');
    add('pre',record.trace.spans.map((span,i)=>(span.depth?'    ':'')+(i+1)+'  '+span.name).join('\n'));
    add('h3','Hosted evaluations');
    add('p','Expected outcome and recorded score. Three rejections were expected. These scores measure separate cases.');
    for(const e of record.evaluations)add('p',e.scenario+' · '+e.expected+' · '+e.score).className='result';
    const trace=add('details','');
    const title=add('summary','Trace, run and evaluation IDs');
    const ids=add('pre',[record.trace.project,record.trace.id,record.runId,record.commit,...record.evaluations.map(e=>e.scenario+' · '+e.metric+'\n'+e.id),...record.sources.map(s=>s.path+'\n'+s.sha256)].join('\n'));
    trace.append(title,ids);
    panel.scrollTop=0;
  }
  const select=dialog.querySelector('select');
  data.runs.forEach((run,i)=>select.add(new Option('Run 0'+(i+1)+'  /  '+run.startedAt.slice(11,19)+' UTC',i)));
  select.onchange=()=>render(Number(select.value));
  dialog.querySelector('button').onclick=()=>dialog.close();
  return (first=false)=>{if(first===true) select.value='0'; render(Number(select.value));dialog.showModal()};
}
