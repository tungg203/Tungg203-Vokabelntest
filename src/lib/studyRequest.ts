import { aiHeaders } from './supabase';

export async function studyRequest(path:string, body:object, preview:(text:string)=>void) {
  const headers=await aiHeaders();
  headers.set('Accept','application/x-ndjson');
  const res=await fetch(path,{method:'POST',headers,body:JSON.stringify(body)});
  if(!res.ok || !res.body || !res.headers.get('content-type')?.includes('application/x-ndjson')){
    const data=await res.json();
    if(!res.ok) throw new Error(data.error||'Không tải được kết quả.');
    return data;
  }
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='';
  while(true){
    const {done,value}=await reader.read();
    if(done)throw new Error('Kết nối bị ngắt. Hãy thử lại.');
    buffer+=value;
    const lines=buffer.split('\n');
    buffer=lines.pop()!;
    for(const line of lines){
      const data=JSON.parse(line);
      if(data.error)throw new Error(data.error);
      if(typeof data.preview==='string')preview(data.preview);
      else return data;
    }
  }
}

export function remember<T>(cache:Map<string,T>,key:string,value:T) {
  if(cache.size>=50)cache.delete(cache.keys().next().value!);
  cache.set(key,value);
}
