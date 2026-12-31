// Local-only, read-only. Never print object contents, names, paths or matched values.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
function git(args,input){
  return execFileSync('git',args,{cwd:root,input,stdio:['pipe','pipe','pipe'],
    env:{...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'},
    windowsHide:true,maxBuffer:256*1024*1024,timeout:120000});
}

const rules={
  privateKey:/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,
  token:/\b(?:gh[pousr]_|github_pat_|nvapi-|gsk_|sk-(?:proj-|ant-)?|xox[baprs]-|AIza|AKIA|ASIA|npm_)[\w-]{16,}/,
  bearer:/\bBearer[ \t]+[\w.+/=-]{20,}/i,
  jwt:/\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/,
  embeddedCredential:/\b(?:https?|postgres(?:ql)?|redis|mongodb(?:\+srv)?):\/\/[^/\s:@]{1,80}:[^/\s@]{5,128}@/i,
  assignedCredential:/\b(?:[a-z0-9_]{0,32}_)?(?:api[-_]?key|password|passwd|secret(?:[-_]?key)?|access[-_]?token|auth[-_]?token|private[-_]?key|client[-_]?secret)["']?[ \t]{0,16}[:=][ \t]{0,16}["']?[\w+/.-]{12,}/i,
  email:/[\w.+-]{1,64}@[\w.-]{1,128}\.[a-z]{2,24}\b/i,
  personalPath:/(?:\b[a-z]:[\\/]+users|\/(?:home|Users))[\\/]+[^\\/ \t\r\n'"]{1,80}/i,
  phone:/(?:^|[ \t(])\+[1-9]\d{0,2}[ -]?\(?\d{2,4}\)?[ -]?\d{3,4}[ -]?\d{4}\b/m,
};
const counts={},examples={},types={},checked=new Set();
const hit=(area,category,id)=>{
  const group=area+'.'+category;
  counts[group]=(counts[group]??0)+1;
  const refs=examples[group]??=[];
  if(refs.length<12)refs.push(id.slice(0,12));
};
function inspect(area,text,id){
  for(const [category,rule] of Object.entries(rules)){
    if(category==='email'&&!text.includes('@'))continue;
    if(category==='phone'&&!text.includes('+'))continue;
    if(!rule.test(text))continue;
    hit(area,category,id);
    if(area!=='text')continue;
    // Supplement raw flags, keeping all candidates visible for manual review.
    const matches=()=>text.matchAll(new RegExp(rule.source,rule.flags+'g'));
    if(category==='assignedCredential'&&Array.from(matches()).every(([s])=>
      /[:=][ \t]*(?:process|env|opts|input|config|options|credentials)\./i.test(s)))
      hit('context','propertyReferencesOnly',id);
    if(category==='email'&&Array.from(matches()).every(([s])=>
      /(?:\.invalid|\.example|@example\.(?:com|org|net)|\.local|\.test)$/i.test(s)))
      hit('context','reservedEmailDomainsOnly',id);
    if(category==='embeddedCredential'&&Array.from(matches()).every(([s])=>
      /:(?:pass\w*|user\w*|secret\w*|credential\w*)@$/i.test(s)))
      hit('context','placeholderLikeUrlsOnly',id);
    if(category==='personalPath'&&Array.from(matches()).every(([s])=>
      /[\\/](?:user|runner|node|codespace|root|vscode)$/i.test(s)))
      hit('context','genericProfilePathsOnly',id);
  }
}

function scan(){
  assert.equal(resolve(git(['rev-parse','--show-toplevel']).toString().trim()),root);
  assert.equal(git(['rev-parse','--is-shallow-repository']).toString().trim(),'false');
  const width=git(['rev-parse','--show-object-format']).toString().trim()==='sha256'?32:20;
  const list=git(['rev-list','--objects','--all','--no-object-names']);
  const ids=list.toString().trim().split(/\r?\n/);
  const batch=git(['cat-file','--batch'],list);
  let offset=0,blobBytes=0;
  const entries=new Map(),roots=new Set(),paths=new Set();
  for(const id of ids){
    const end=batch.indexOf(10,offset);
    assert(end>=offset);
    const [actual,type,size]=batch.toString('ascii',offset,end).split(' ');
    assert.equal(actual,id);
    assert(['commit','tag','tree','blob'].includes(type)&&/^\d+$/.test(size));
    offset=end+1+Number(size);
    assert.equal(batch[offset++],10);
    const bytes=batch.subarray(end+1,offset-1);
    checked.add(id);
    types[type]=(types[type]??0)+1;
    if(type==='tree'){
      const items=[];
      for(let i=0;i<bytes.length;){
        const space=bytes.indexOf(32,i),zero=bytes.indexOf(0,space+1);
        assert(space>i&&zero>space&&zero+1+width<=bytes.length);
        items.push([bytes.toString('utf8',space+1,zero),bytes.toString('hex',zero+1,zero+1+width)]);
        i=zero+1+width;
      }
      entries.set(id,items);
    }else if(type==='commit'||type==='tag'){
      const text=bytes.toString('utf8'),split=text.indexOf('\n\n');
      assert(split>0);
      const header=text.slice(0,split);
      if(type==='commit')roots.add(header.split('\n')[0].slice(5));
      for(const line of header.split('\n')){
        const role=/^(author|committer|tagger) /.exec(line)?.[1];
        if(!role)continue;
        hit(role,'identity',id);
        if(!/@(?:users\.)?noreply\.github\.com>/i.test(line))hit(role,'nonNoreplyContact',id);
        if(/@[^.>\s]+>/.test(line))hit(role,'machineLocalContact',id);
        inspect(role,line,id);
      }
      inspect(type+'Message',text.slice(split+2),id);
    }else{
      blobBytes+=bytes.length;
      const binary=bytes.includes(0);
      if(binary)hit('blob','binaryReview',id);
      inspect(binary?'binary':'text',bytes.toString('latin1'),id);
    }
  }
  assert.equal(offset,batch.length);
  // Include tree refs outside ordinary commit roots.
  const children=new Set();
  for(const items of entries.values())for(const [,child] of items)children.add(child);
  for(const id of entries.keys())if(!children.has(id))roots.add(id);
  function walk(id,prefix=''){
    for(const [name,child] of entries.get(id)){
      const path=prefix+name;
      if(entries.has(child)){walk(child,path+'/');continue}
      if(paths.has(path))continue;
      paths.add(path);
      inspect('path',path,child);
      if(/(?:^|\/)(?:\.env(?!\.example$)(?:\..*)?|id_(?:rsa|ed25519)|[^/]+\.(?:p12|pfx|key|pem))$/i.test(path))
        hit('path','sensitiveFilename',child);
      if(!checked.has(child))hit('path','externalPointer',child);
    }
  }
  for(const id of roots)walk(id);
  return {scope:'all local refs',types,blobBytes,paths:paths.size,counts,examples,
    limitations:'Heuristic matches only. References are object ID prefixes, up to 12 per category. Binary media need visual review. No remote or unreachable objects examined.'};
}
try{console.log(JSON.stringify(scan(),null,2))}
catch{console.error('History scan incomplete. Raw diagnostic withheld.');process.exitCode=1}
