const digest = '526f71e3cc52d3ee1fd216dc379df114856b1887fe7977cdd41a215a17580286';
export async function checkedReplay(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b=>b.toString(16).padStart(2,'0')).join('')!==digest)
    throw Error('Replay integrity check failed');
  return data;
}
export function evidence(data) {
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
    add('small','VERIFIED REPLAY   /   0'+(i+1));
    add('h2','The request recovered.');
    add('p','Redis restarted empty. After a new write, the same route returned a successful response.');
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
    add('p','The health check stayed green during the outage. Only a read through the full dependency chain exposed the timeout.');
    const details=add('details','');
    const summary=document.createElement('summary');
    summary.textContent='Recorded sources';
    const code=document.createElement('pre');
    code.textContent=[run.startedAt,run.source,'SHA-256 '+run.hash,'Source '+data.sourceCommit,...data.edges.map(edge=>edge.from+' → '+edge.to+'   '+edge.source)].join('\n');
    details.append(summary,code);
    dialog.scrollTop=0;
  }
  const select=dialog.querySelector('select');
  data.runs.forEach((run,i)=>select.add(new Option('Run 0'+(i+1)+'  /  '+run.startedAt.slice(11,19)+' UTC',i)));
  select.onchange=()=>render(Number(select.value));
  dialog.querySelector('button').onclick=()=>dialog.close();
  return (first=false)=>{if(first===true) select.value='0'; render(Number(select.value));dialog.showModal()};
}
