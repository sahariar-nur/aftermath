import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const base=new URL('../docs/track05/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',base)));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const cell=s=>'<td>'+esc(s)+'</td>';
const row=a=>'<tr>'+a.map(cell).join('')+'</tr>';
const head=a=>'<thead><tr>'+a.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead>';
export function review(){
 const trace=read('trace-29'),run=read('browser-29'),proof=read('proof');
 const {spans,evaluations}=trace, [root,...children]=spans;
 assert.equal(run.id,trace.id);
 assert.equal(run.trace.traceId,trace.traceId);
 assert.equal(run.trace.verified,true);
 assert.deepEqual(children.map(s=>s.name),run.trace.steps);
 assert.equal(new Set(spans.map(s=>s.spanId)).size,spans.length);
 assert.equal(root.name,'aftermath.track05');
 assert.equal(run.decision.verdict,'BLOCK');
 assert.equal(run.decision.alternative,'IN_PLACE');
 assert.deepEqual(evaluations.map(e=>[e.name,e.score]),run.evaluations.map(e=>[e.name,e.score]));
 for(const s of spans){
   assert.match(s.spanId,/^[a-f0-9]{16}$/);
   assert.ok(Date.parse(root.start)<=Date.parse(s.start)&&Date.parse(s.end)<=Date.parse(root.end));
   assert.ok(s.ms>=0&&Math.abs(Date.parse(s.end)-Date.parse(s.start)-s.ms)<=1);
 }
 const duration=v=>v>=1000?(v/1000).toFixed(2)+' s':v+' ms';
 const c=run.comparison;
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>AFTERMATH | Recorded evidence</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#07111f;color:#eef4fe;font:17px/1.4 system-ui,sans-serif}
main{max-width:1440px;margin:auto;padding:3vw 4vw}header,section{border-top:1px solid #34506c;padding:16px 0}
header{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font:600 14px monospace;letter-spacing:.11em;color:#acd5ff}
h1{font-size:clamp(34px,4vw,62px);line-height:1.08;letter-spacing:-.045em;margin:14px 0}
h2{font-size:22px;letter-spacing:-.02em;margin:0 0 12px}
p{color:#c0cfe3;margin:9px 0}strong,td:last-child{color:#89f5ce}b{color:#ffc080}code{overflow-wrap:anywhere;color:#b8dafd;font-size:15px}
.grid{display:grid;grid-template-columns:1.12fr 1fr;gap:3vw;margin:26px 0 10px}section{min-width:0}
table{width:100%;border-collapse:collapse;font-size:16px}td,th{padding:8px 6px;text-align:left;border-bottom:1px solid #1d344d}
th{font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:#92b8da}
td:last-child,th:last-child{text-align:right}td:last-child{font-weight:600;white-space:nowrap}
.trace td{font:15px/1.3 monospace}.trace td:nth-child(2){color:#a5bdd7}
details{margin-top:16px;color:#accef5}summary{cursor:pointer}small{color:#9db4cc}
@media(max-width:1020px){.grid{display:block}section{overflow:auto}td{font-size:15px}.trace td{font-size:13px}}
</style></head><body><main>
<header><span>AFTERMATH &nbsp; / &nbsp; SOLOFORGE</span><span>RECORDED EVIDENCE · ${esc(root.start.slice(0,10))} UTC</span></header>
<h1>Health ${esc(c.proposed.health)}. Key ${esc(c.proposed.http)}. <b>Block the restart.</b></h1>
<p>${esc(c.mib)} MiB test · ${esc(run.provider)} / ${esc(run.model)} predicted ${esc(run.prediction)} · <strong>${esc(run.decision.successfulSamples)} matching reads in place</strong></p>
<div class="grid"><section>
<h2>Future AGI · Hosted trace</h2>
<code>${esc(trace.traceId)}</code>
<p>Root ${esc(root.spanId)} · ${esc(duration(root.ms))} total</p>
<table class="trace">${head(['Step','Span ID','Duration'])}<tbody>
${children.map(s=>row([s.name,s.spanId,duration(s.ms)])).join('\n')}
</tbody></table>
<small>Eight child spans retrieved from Future AGI. Durations use the service’s millisecond precision. This is a local view.</small>
</section><section>
<h2>Groundedness · Three hosted evaluations</h2>
<table>${head(['Claim','Score'])}<tbody>
${evaluations.map(e=>row([e.claim,e.score])).join('\n')}
</tbody></table>
<p>The second claim is a deliberate negative control. It contradicts the observed loss.</p>
<details><summary>Evidence and evaluation IDs</summary><p>${esc(trace.context)}</p>
${evaluations.map(e=>'<p>'+esc(e.name)+' · <code>'+esc(e.evaluationId)+'</code></p>').join('')}</details>
<section style="margin-top:25px"><h2>Separate local ALK check · Same digest</h2>
<table>${head(['Option','Reason','Score'])}<tbody>
${proof.sameDigestCheck.map(m=>row([m.option,m.reason,m.output])).join('\n')}
</tbody></table><p>Reject invalid evaluations. Count the matching digest only with the TypeScript option.</p>
</section></section></div>
<section><h2>Recovery · Separate runs with fresh keys</h2>
<p>Episode ${esc(proof.before.episode)} stopped after ${esc(proof.before.executed.join(' → '))}. Redis retained the value, but ${esc(proof.before.stillDown.join(', '))} remained down. ALK scored ${esc(proof.before.alk)}.</p>
<table>${head(['Next move','Decision source','ALK after probe'])}<tbody>
${proof.after.plans.map((p,i)=>row([p.move,p.source,proof.after.probeScores[i+1]])).join('\n')}
</tbody></table><p>The adaptive run had one additional move. Only the final probe recovered the HTTP value.</p>
<small>Comparison · ${esc(run.id)}<br>Earlier policy · ${esc(proof.before.run)}<br>Adaptive run · ${esc(proof.after.run)}</small>
</section></main></body></html>\n`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 writeFileSync(new URL('review.html',base),review());
