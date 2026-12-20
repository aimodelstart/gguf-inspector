/* GGUF Inspector: dependency-free, bounded reader for selected metadata. */
(function(root){
'use strict';
const MAX_PREFIX=8*1024*1024, MAX_FILES=32, MAX_TOTAL=64*1024*1024;
const types=[1,1,2,2,4,4,4,1,0,0,8,8,8];
const retained={'general.architecture':8,'general.file_type':4,'general.alignment':4,'split.no':2,'split.count':2,'split.tensors.count':5};
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
class InspectError extends Error{constructor(code,message){super(message);this.code=code;}}
function bad(code,message){throw new InspectError(code,message);}
function parse(prefix,fileSize=prefix.byteLength){
 if(!(prefix instanceof Uint8Array)||!Number.isSafeInteger(fileSize)||fileSize<prefix.byteLength||prefix.byteLength>MAX_PREFIX)bad('limit','Invalid prefix or file-size limit.');
 const v=new DataView(prefix.buffer,prefix.byteOffset,prefix.byteLength);
 let p=0,le=true,remainingOperations=1200000;
 function take(n){
  if(!Number.isSafeInteger(n)||n<0||n>fileSize-p)bad('invalid','Declared field extends beyond the file.');
  if(n>prefix.length-p)bad('limit','Metadata or tensor directory exceeds the inspected prefix.');
  const a=p;p+=n;return a;
 }
 const u32=()=>v.getUint32(take(4),le),u16=()=>v.getUint16(take(2),le),i32=()=>v.getInt32(take(4),le),u64=()=>v.getBigUint64(take(8),le);
 function asCount(n,limit){if(n>BigInt(limit))bad('limit','Section count exceeds this inspector’s safety limit.');return Number(n);}
 function span(limit=MAX_PREFIX){const n=asCount(u64(),limit);return [take(n),n];}
 const dec=new TextDecoder('utf-8',{fatal:true});
 function decode(a,n){try{return dec.decode(prefix.subarray(a,a+n));}catch{bad('invalid','Invalid UTF-8 in inspected field.');}}
 function skip(type,depth=0){
  if(depth>5||--remainingOperations<0)bad('limit','Metadata nesting or operation limit exceeded.');
  if(!Number.isInteger(type)||type<0||type>=types.length)bad('unsupported','Unknown metadata value type.');
  if(types[type]){
   const a=take(types[type]);if(type===7&&prefix[a]>1)bad('invalid','Invalid boolean value.');return;
  }
  if(type===8){span();return;}
  const kind=u32(),count=asCount(u64(),1000000);
  if(kind>12)bad('unsupported','Unknown array element type.');
  if(types[kind]&&kind!==7){take(count*types[kind]);return;}
  for(let i=0;i<count;i++)skip(kind,depth+1);
 }
 if(take(4)!==0||prefix[0]!==71||prefix[1]!==71||prefix[2]!==85||prefix[3]!==70)bad('invalid','Missing GGUF magic.');
 const pos=take(4),lv=v.getUint32(pos,true),bv=v.getUint32(pos,false);
 if(lv!==3&&bv!==3)bad('unsupported','Only GGUF version 3 is supported.');
 le=lv===3;
 const tensors=asCount(u64(),100000), pairs=asCount(u64(),32768);
 const selected=Object.create(null),seen=new Set();
 for(let i=0;i<pairs;i++){
  const [a,n]=span(65535),key=decode(a,n),type=u32();
  if(!/^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/.test(key))bad('invalid','Invalid metadata key syntax.');
  if(seen.has(key))bad('invalid','Duplicate metadata key.');
  seen.add(key);
  if(!own(retained,key)){skip(type);continue;}
  if(type!==retained[key])bad('invalid','Unexpected type for supported metadata field '+key+'.');
  if(type===8){const [s,len]=span(128),value=decode(s,len);selected[key]=/^[A-Za-z0-9_.-]+$/.test(value)?value:null;}
  else selected[key]=type===2?u16():type===4?u32():i32();
 }
 const alignment=selected['general.alignment']??32;
 if(alignment===0||alignment%8!==0)bad('invalid','GGUF alignment must be a nonzero multiple of eight.');
 const splitCount=selected['split.count'],splitNo=selected['split.no'],splitTensors=selected['split.tensors.count'];
 // llama-gguf-split merge output keeps the first index and sets split.count to zero.
 if(splitCount>0&&(splitNo===undefined||splitNo>=splitCount)||splitCount===0&&splitNo!==undefined&&splitNo!==0||splitNo!==undefined&&splitCount===undefined
      ||splitTensors!==undefined&&(splitCount===undefined||splitTensors<tensors))bad('invalid','Inconsistent split metadata.');
 const names=new Set();
 let maxOffset=-1n;
 for(let i=0;i<tensors;i++){
  const [a,n]=span(65535),name=decode(a,n);
  if(!n||names.has(name))bad('invalid','Empty or duplicate tensor name.');
  names.add(name);
  const dims=u32();
  if(dims<1||dims>4)bad('invalid','Unsupported tensor dimension count.');
  for(let d=0;d<dims;d++)if(u64()===0n)bad('invalid','Zero tensor dimension.');
  u32(); // Tensor type is deliberately not interpreted.
  const offset=u64();
  if(offset%BigInt(alignment))bad('invalid','Unaligned tensor data offset.');
  if(offset>maxOffset)maxOffset=offset;
 }
 const tensorBase=p+(alignment-p%alignment)%alignment;
 if(tensors&&(tensorBase>=fileSize||BigInt(tensorBase)+maxOffset>=BigInt(fileSize)))bad('invalid','Tensor data start or an offset is outside the file.');
 return {version:3,byteOrder:le?'little-endian':'big-endian',tensorCount:tensors,metadataCount:pairs,alignment,architecture:selected['general.architecture']??null,fileType:selected['general.file_type']??null,splitCount:splitCount??null,splitIndex:splitNo??null,declaredTensorTotal:splitTensors??null};
}
function inspectSet(files){
 const groups=new Map(),issues=[],ungrouped=[];
 for(const f of files){
  if(f.error){issues.push('One or more files could not be inspected.');continue;}
  const m=/^(.+)-([0-9]{5})-of-([0-9]{5})\.gguf$/i.exec(f.name);
  if(!m){if((f.info.splitCount??1)>1)issues.push('A split file lacks a recognized shard filename: '+f.name);else ungrouped.push(f.name);continue;}
  const [,stem,number,total]=m, index=Number(number),count=Number(total);
  if(!count||index<1||index>count){issues.push('Invalid shard name numbering: '+f.name);continue;}
  const x=groups.get(stem)??{stem,expected:count,members:new Map(),warnings:[]};groups.set(stem,x);
  if(x.expected!==count)x.warnings.push('Filename totals disagree.');
  if(x.members.has(index)){x.warnings.push('Duplicate filename shard number.');continue;}
  x.members.set(index,f.info);
  if(f.info.splitIndex!==index-1||f.info.splitCount!==count)x.warnings.push('Filename and split metadata disagree or metadata is absent.');
 }
 const sets=Array.from(groups.values(),x=>{
  const {stem,expected,members,warnings}=x;
  const vals=Array.from(members.values());
  if(new Set(vals.map(v=>v.architecture).filter(Boolean)).size>1)warnings.push('Architecture fields disagree.');
  if(new Set(vals.map(v=>v.fileType).filter(v=>v!==null)).size>1)warnings.push('File-type fields disagree.');
  const declared=new Set(vals.map(v=>v.declaredTensorTotal).filter(v=>v!==null));
  if(declared.size>1)warnings.push('Declared tensor totals disagree.');
  if(members.size===expected&&declared.size===1&&vals.reduce((n,v)=>n+v.tensorCount,0)!==[...declared][0])warnings.push('Sum of shard tensor counts disagrees with the declared total.');
  const missingCount=expected-[...members.keys()].filter(i=>i<=expected).length,missing=[];
  for(let i=1;i<=expected&&missing.length<12;i++)if(!members.has(i))missing.push(i);
  return {stem,expected,seen:members.size,missingCount,missing,warnings:[...new Set(warnings)],status:warnings.length?'inconsistent':missingCount?'incomplete':'headers agree'};
 });
 return {sets,issues:[...new Set(issues)],ungrouped};
}
const api={MAX_PREFIX,MAX_FILES,MAX_TOTAL,parse,inspectSet};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GGUFInspector=api;
})(globalThis);
