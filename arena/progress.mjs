// Only stages emitted by the trusted runner can reach the operator.
// Keep stdout for the original evidence checks, and never use progress to score.
export const stages={
  installing:'Installing the local evaluator',
  testing:'Checking the evaluator against known inputs',
  building:'Building the API image',
  launching:'Starting the isolated services',
  measuring:'Testing requests against Redis',
  inplace:'Testing the live memory change',
  restart:'Testing a restart on the same starting data',
  removing:'Removing the temporary project'
};

export function watchProgress(stream,onState){
  let fragment='',discard=false;
  stream.on('data',chunk=>{
    const parts=chunk.toString().split('\n');
    for(const [i,part] of parts.entries()){
      if(!discard)fragment+=part;
      if(fragment.length>64){fragment='';discard=true}
      if(i===parts.length-1)break;
      const phase=/^AF_PHASE ([a-z]+)\r?$/.exec(fragment)?.[1];
      if(!discard&&Object.hasOwn(stages,phase))onState?.('phase '+phase);
      fragment='';
      discard=false;
    }
  });
}
