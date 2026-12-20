import base64, json, struct
from pathlib import Path

root=Path(__file__).parent
out=root/'fixtures'
out.mkdir(exist_ok=True)

def gguf(*,endian='<', split=None, filename_index=None, arch='llama', offset=0, duplicate=False, dtype_error=False, nested=False):
    pack=lambda f,*x:struct.pack(endian+f,*x)
    string=lambda s:pack('Q',len(s.encode()))+s.encode()
    kv=lambda k,t,v:string(k)+pack('I',t)+v
    pairs=[kv('general.architecture',8,string(arch)),kv('general.file_type',4,pack('I',0)),
           kv('ignored.private',8,string('SYNTHETIC_PRIVATE_VALUE_NOT_FOR_DISPLAY'))]
    if split is not None:
        pairs.extend([kv('split.no',2,pack('H',filename_index)),kv('split.count',4 if dtype_error else 2,pack('I' if dtype_error else 'H',split)),kv('split.tensors.count',5,pack('i',2))])
    if nested:pairs.append(kv('other.array',9,pack('IQ',9,1)+pack('IQB',7,1,1)))
    if duplicate:pairs.append(pairs[0])
    header=b'GGUF'+pack('IQQ',3,1,len(pairs))+b''.join(pairs)
    info=string('weight')+pack('IQIQ',1,1,0,offset)
    data=header+info
    return data+bytes((-len(data))%32)+pack('f',0.0)

fixtures={
 'toy-00001-of-00002.gguf':gguf(split=2,filename_index=0,nested=True),
 'toy-00002-of-00002.gguf':gguf(split=2,filename_index=1),
 'wrong-00001-of-00002.gguf':gguf(split=2,filename_index=1),
 'complete-single.gguf':gguf(),
 'big-endian.gguf':gguf(endian='>'),
 'unaligned.gguf':gguf(offset=1),
 'past-eof.gguf':gguf(offset=224),
 'duplicate.gguf':gguf(duplicate=True),
 'bad-split-type.gguf':gguf(split=2,filename_index=0,dtype_error=True),
 'merged-marker.gguf':gguf(split=0,filename_index=0),
}
fixtures['truncated.gguf']=fixtures['complete-single.gguf'][:5]
fixtures['not-gguf.gguf']=b'BAD!'+fixtures['complete-single.gguf'][4:]
fixtures['old-version.gguf']=b'GGUF'+struct.pack('<I',2)+fixtures['complete-single.gguf'][8:]
for name,data in fixtures.items():(out/name).write_bytes(data)
samples=[[name,base64.b64encode(data).decode()] for name,data in fixtures.items() if name.startswith('toy-')]
(root/'samples.js').write_text('const GGUFSamples='+json.dumps(samples,separators=(',',':'))+';\n', encoding='utf-8')
