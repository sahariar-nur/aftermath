// Milliseconds of staged playback. The two reveals wait for the presenter.
export const durations=[7000,11000,8000,5000,8000,6000,6000,8000,8000,8000];
export const pauses=[4,7];
export const duration=durations.reduce((a,b)=>a+b);
export const atStep=i=>durations.slice(0,i).reduce((a,b)=>a+b,0);
export function verdict(run){
  if(run.outageHealth===200 && run.outage===null && run.outageError==='TimeoutError'
    && run.baseline===200 && run.emptyAfterRestart===404)return 'Block';
  return 'Review';
}
export function scene(i,u){
  if(i===3)return [u*1.65,0,false];
  if(i===4||i===5)return [1.65,0,false];
  if(i===6)return [1.65*(1-u),0,true];
  return [-.4,i>7?1:0,false];
}
export function narrative(run,record){
  const [,proposed,safe]=record.phases;
  const matched=record.evaluations.filter(e=>e.score===(e.expected==='PASS'?1:0)).length;
  return [
    ['Proposed decision  /  Replay','Can we stop\nRedis?','Before taking Redis offline, ask AFTERMATH to check whether real requests will still work.'],
    ['Future AGI trace  /  Nginx','AFTERMATH\ninvestigates.','The agent maps dependencies, reads the evidence and calls Groq to predict the impact.','trace'],
    ['Future AGI evals  /  Nginx','The forecast\nmissed.', matched+' separate safety checks matched expectations, including three rejections. We removed local fallback scoring.','eval'],
    ['Second sandbox  /  Traefik','Follow the\nrequest.','Now test a second system. Traefik routes the read to an API that needs Redis.'],
    ['Hidden conflict  /  Traefik','A green check\nhides a failure.','The health endpoint still answers. The read depends on Redis and never receives an HTTP response.','conflict'],
    ['AFTERMATH  /  Replay policy',verdict(run)+' the\nshutdown.','The proposed stop breaks a working read. This recommendation comes from the recorded probes. No live change was made.'],
    ['Rewind  /  Request time','Trace it\nback.','Follow the failed read back to Redis. Reversing the animation cannot restore stored data.','time'],
    ['Restart probe  /  Traefik','Redis is back.\nThe data is not.','The first read after restart found no value. Only a fresh write allowed the next read to succeed.','empty'],
    ['Verified alternative  /  Nginx','Keep Redis\nrunning.','Back in the first sandbox, wait for Redis PONG. Probe both web replicas before starting Nginx. Leave Redis online.','safe',safe],
    ['Before and after  /  Nginx','Protect the\nreal request.','Adding diagnostics did not save the read. Keeping Redis available did. AFTERMATH recommends blocking the stop.','compare',proposed,safe]
  ];
}

export function illustration(host,chapter,run,record){
  host.replaceChildren();
  const [, , ,kind,value,other]=chapter;
  host.dataset.kind=kind||'';
  const item=(name,text,style='')=>{
    const row=document.createElement('div'),title=document.createElement('small'),answer=document.createElement('strong');
    row.className=style;
    title.textContent=name;answer.textContent=text;row.append(title,answer);host.append(row);
  };
  if(kind==='trace')record.trace.spans.forEach(({name,depth},i)=>item('0'+(i+1),name,depth?'nested':''));
  if(kind==='eval'){
    item('Model predicted','HTTP '+record.model.predicted);
    item('Sandbox observed','Timeout','danger');
    const table=document.createElement('section');
    for(const e of record.evaluations){
      const line=document.createElement('span');
      line.textContent=e.scenario+' · '+e.score;
      table.append(line);
    }
    host.append(table);
  }
  if(kind==='conflict'){
    item('Health check',run.outageHealth+' OK');
    item('Real request','Timeout '+run.outageMs+' ms','danger');
  }
  if(kind==='time')item('◀◀  Request clock','');
  if(kind==='empty')item('First GET after restart',run.emptyAfterRestart+' Empty','danger');
  if(kind==='safe')item('Before → After',value.before+' → '+value.after+' OK','verified');
  if(kind==='compare'){
    item('Diagnostics + stop',value.before+' → '+(value.after??'Timeout'),'danger');
    item('Keep Redis',other.before+' → '+other.after,'verified');
  }
}
