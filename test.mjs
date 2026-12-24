import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import inspector from './inspector.js';
const fixture=name=>readFileSync(new URL('./fixtures/'+name+'.gguf',import.meta.url));
const parser=name=>{let data=fixture(name);return inspector.parse(data,data.length);};
const cli=(...paths)=>spawnSync(process.execPath,['cli.mjs',...paths],{encoding:'utf8'});
const first=parser('toy-00001-of-00002');
assert.equal(first.splitIndex,0);assert.equal(first.splitCount,2);
assert.equal(parser('big-endian').byteOrder,'big-endian');
assert.equal(parser('merged-marker').splitCount,0);
assert.doesNotMatch(JSON.stringify(first),/SYNTHETIC_PRIVATE_VALUE|ignored.private|weight/);
for(const [name,code] of Object.entries({'old-version':'unsupported','not-gguf':'invalid','truncated':'invalid','unaligned':'invalid','past-eof':'invalid','duplicate':'invalid','bad-split-type':'invalid'}))assert.throws(()=>parser(name),e=>e.code===code,name);
assert.throws(()=>inspector.parse(fixture('complete-single').subarray(0,25),fixture('complete-single').length),e=>e.code==='limit');
const p1='fixtures/toy-00001-of-00002.gguf',p2='fixtures/toy-00002-of-00002.gguf';
let r=cli(p1,p2);assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).sets[0].status,'headers agree');
r=cli(p1);assert.equal(r.status,1);assert.deepEqual(JSON.parse(r.stdout).sets[0].missing,[2]);
// Header agreement is intentionally not tensor-content integrity.
const scratch=mkdtempSync(join(tmpdir(),'gguf-inspector-scope-'));
try {
  const names=['toy-00001-of-00002','toy-00002-of-00002'];
  const runPair=label=>cli(...names.map(name=>join(scratch,label,name+'.gguf')));
  for(const label of ['original','changed']) {
    const folder=join(scratch,label);mkdirSync(folder);
    for(const name of names)writeFileSync(join(folder,name+'.gguf'),fixture(name));
  }
  const changedPath=join(scratch,'changed',names[1]+'.gguf');
  const original=fixture(names[1]),changed=Buffer.from(original);
  assert.equal(changed.readFloatLE(changed.length-4),0);
  changed.writeFloatLE(1,changed.length-4);
  assert.equal(changed.length,original.length);
  assert.deepEqual(changed.subarray(0,-4),original.subarray(0,-4));
  const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  assert.notEqual(digest(changed),digest(original));
  writeFileSync(changedPath,changed);
  const before=runPair('original'),after=runPair('changed');
  assert.equal(before.status,0);assert.equal(after.status,0);
  assert.equal(before.stdout,after.stdout);
  const report=JSON.parse(after.stdout).sets[0];
  assert.equal(report.status,'headers agree');
  assert.deepEqual(report.missing,[]);assert.deepEqual(report.warnings,[]);
  assert.deepEqual(fixture(names[1]),original); // original fixture is unchanged
  console.log('PASS: changed synthetic payload has a different SHA-256 but identical header report.');
} finally {rmSync(scratch,{recursive:true,force:true});}
r=cli(p1,p1);assert.equal(r.status,1);assert.match(r.stdout,/Duplicate filename shard/);
r=cli('fixtures/wrong-00001-of-00002.gguf');assert.equal(r.status,1);assert.match(r.stdout,/Filename and split metadata disagree/);
const setFiles=[{name:'test-00001-of-00002.gguf',info:first},{name:'test-00002-of-00002.gguf',info:{...parser('toy-00002-of-00002'),tensorCount:2}}];
assert.match(inspector.inspectSet(setFiles).sets[0].warnings.join(),/tensor counts/);
r=cli('fixtures/big-endian.gguf','fixtures/merged-marker.gguf');assert.equal(r.status,0);
r=cli('/secret/path/nonexistent.gguf');assert.equal(r.status,1);assert.doesNotMatch(r.stdout,/secret\/path/);
r=cli(...Array(33).fill(p1));assert.equal(r.status,2);
const html=readFileSync('index.html','utf8');assert.equal((html.match(/https:\/\/aimodelstart\.com/g)||[]).length,1);assert.match(html,/connect-src 'none'/);
console.log('PASS: v3 LE/BE, nested metadata, merge zero marker, malformed/limit scenarios, privacy, and actual CLI complete/missing/mixed/duplicate cases.');
