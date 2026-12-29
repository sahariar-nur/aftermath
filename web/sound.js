// Local, non-musical filtered noise. No device access or external requests.
export function effects(button){
  let ctx, enabled=false;
  function sweep(frequency, end, duration){
    if(!enabled)return;
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    const t=ctx.currentTime;
    src.buffer=buffer;filter.type='lowpass';filter.Q.value=2;
    filter.frequency.setValueAtTime(frequency,t);
    filter.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.12,t+.05);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    src.connect(filter).connect(gain).connect(ctx.destination);src.start(t);
  }
  button.onclick=async()=>{
    ctx??=new AudioContext();
    enabled=!enabled;
    if(enabled)await ctx.resume();else {await ctx.close();ctx=null}
    button.setAttribute('aria-pressed',String(enabled));
    button.lastElementChild.textContent=enabled?'Sound on':'Sound off';
    sweep(950,350,.32);
  };
  return sweep;
}
