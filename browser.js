'use strict';
(() => {
const api=globalThis.GGUFInspector;
const by=id=>document.getElementById(id);let current=0;
const initial='Choose files or try the sample.';
function reset(s){by('status').textContent=s;by('results').hidden=true;by('summary').replaceChildren();by('details').textContent='';}
async function run(inputs){
 const n=++current;reset('Reading local prefixes…');
 if(!inputs.length){reset(initial);return;}
 if(inputs.length>api.MAX_FILES){reset('Choose at most 32 files.');return;}
 const files=[];let budget=api.MAX_TOTAL;
 for(const input of inputs){
  try{
   if(!/\.gguf$/i.test(input.name))throw new Error('Expected a .gguf filename.');
   const length=Math.min(input.size,api.MAX_PREFIX);
   if(length>budget)throw new Error('Batch prefix budget exceeded.');
   budget-=length;
   const prefix=new Uint8Array(await input.slice(0,length).arrayBuffer());
   if(n!==current)return;
   if(prefix.length!==length)throw new Error('Could not read the requested file prefix.');
   files.push({name:input.name,info:api.parse(prefix,input.size)});
  }catch(e){files.push({name:input.name,error:{code:e.code??'input',message:e.message}});}
 }
 if(n!==current)return;
 const review=api.inspectSet(files);
 function write(text){const p=document.createElement('p');p.textContent=text;by('summary').append(p);}
 for(const g of review.sets){
  write(g.stem+': '+g.status+' · '+g.seen+'/'+g.expected+' selected');
  if(g.missingCount)write('Missing numbered parts: '+g.missing.join(', ')+(g.missingCount>g.missing.length?' …':'')+' ('+g.missingCount+' total).');
  for(const w of g.warnings)write(w);
 }
 for(const issue of review.issues)write(issue);
 for(const f of files)if(f.error)write(f.name+': '+f.error.message);
 if(review.ungrouped.length)write(review.ungrouped.length+' file(s) checked without recognized split numbering.');
 by('status').textContent='Finished local inspection.';
 by('details').textContent=JSON.stringify({files,...review},null,2);
 by('results').hidden=false;
}
if(!api){reset('Local script unavailable. Use the documented CLI.');return;}
by('files').addEventListener('change',e=>run(Array.from(e.target.files)));
by('sample').addEventListener('click',()=>{by('files').value='';run(GGUFSamples.map(([name,value])=>new File([Uint8Array.from(atob(value),x=>x.charCodeAt(0))],name)));});
by('clear').addEventListener('click',()=>{current++;by('files').value='';reset(initial);});
})();
