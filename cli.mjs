#!/usr/bin/env node
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {basename} from 'node:path';
import inspector from './inspector.js';
const {MAX_PREFIX,MAX_FILES,MAX_TOTAL,parse,inspectSet}=inspector;
const paths=process.argv.slice(2);
if(!paths.length||paths[0]==='--help'){
 console.log('Usage: node cli.mjs model.gguf [more-local-shards.gguf]\nOffline local GGUF v3 checks. Emits JSON; reports basenames only.');
 process.exit(paths.length?0:2);
}
if(paths.length>MAX_FILES){console.error('Too many input files (maximum 32).');process.exit(2);}
let budget=MAX_TOTAL;const files=[];
for(const path of paths){
 const name=basename(path);let file;
 try{
  if(!/\.gguf$/i.test(name))throw Error('Expected a .gguf filename.');
  file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const st=await file.stat();if(!st.isFile()||!Number.isSafeInteger(st.size))throw Error('Input must be a regular local file of a representable size.');
  const limit=Math.min(st.size,MAX_PREFIX);
  if(limit>budget)throw Error('Batch prefix budget exceeded.');
  budget-=limit;
  const prefix=Buffer.alloc(limit);let actual=0;
  while(actual<limit){const {bytesRead}=await file.read(prefix,actual,limit-actual,actual);if(!bytesRead)break;actual+=bytesRead;}
  const after=await file.stat();if(actual!==limit||after.size!==st.size||after.mtimeMs!==st.mtimeMs)throw Error('File changed during inspection.');
  files.push({name,info:parse(prefix,st.size)});
 }catch(e){files.push({name,error:{code:e.code??'input',message:e.code&&['ENOENT','EACCES','ENOTDIR','ELOOP','EPERM','EISDIR'].includes(e.code)?'Could not open a regular local file.':e.code&&/^[A-Z0-9_]+$/.test(e.code)?'Local file operation failed.':e.message}});}
 finally{await file?.close();}
}
const sets=inspectSet(files);console.log(JSON.stringify({files,...sets},null,2));
if(files.some(x=>x.error)||sets.issues.length||sets.sets.some(x=>x.status!=='headers agree'))process.exitCode=1;
