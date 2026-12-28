import 'server-only';
import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/rest\/v1\/?$/, ''),process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
  auth:{persistSession:false,autoRefreshToken:false},
});
const secret = process.env.AI_GATE_SECRET?.trim();
class AIError extends Error {
  constructor(message:string, readonly status:number){super(message)}
}
export function aiError(error:unknown) {
  if (error instanceof AIError) return Response.json({error:error.message},{status:error.status});
  if (error instanceof SyntaxError) return Response.json({error:'Dữ liệu không hợp lệ.'},{status:400});
  return Response.json({error:'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.'},{status:503});
}
export async function readBody(req:NextRequest) {
  if (!req.headers.get('content-type')?.startsWith('application/json') || req.headers.get('sec-fetch-site')==='cross-site')
    throw new AIError('Yêu cầu không hợp lệ.',403);
  if (Number(req.headers.get('content-length'))>32000) throw new AIError('Dữ liệu quá dài.',413);
  const text=await req.text();
  if(text.length>24000) throw new AIError('Dữ liệu quá dài.',413);
  return JSON.parse(text);
}
export async function gate(action:string,params:object) {
  if (!secret) throw new Error();
  const {data,error}=await db.rpc('ai_gate',{secret,action,params});
  if(error||!data) throw new Error();
  return data;
}
export async function reserve(req:NextRequest, feature:'grade'|'communication'|'grammar'|'lookup',key?:string) {
  const auth=req.headers.get('authorization');
  let member;
  if(auth){
    const {data,error}=await db.auth.getUser(auth.replace(/^Bearer /,''));
    if(error||!data.user) throw new AIError('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.',401);
    member=data.user.id;
  }
  const ip=process.env.VERCEL ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') : 'local';
  const addr=createHmac('sha256',secret||'').update(ip||'unknown').digest('hex');
  const result=await gate('reserve',{feature,addr,member,key});
  if(result.blocked) throw new AIError(result.blocked==='day' ? 'Đã hết lượt AI hôm nay. Vui lòng thử lại ngày mai.' :
    result.blocked==='pending' ? 'Từ này đang được tra cứu. Thử lại sau vài giây.' : 'Đã đạt giới hạn lượt AI. Hãy thử lại sau một phút.',429);
  return result;
}

export async function generate(id:string,body:object) {
  let state='error', inputs=0, outputs=0;
  try {
    const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',{
      method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY!.trim()},
      body:JSON.stringify(body),signal:AbortSignal.timeout(40000)
    });
    if(res.status===429) throw new AIError('Gemini đã hết lượt tạm thời. Vui lòng thử lại sau.',429);
    if(!res.ok) throw new Error();
    const data=await res.json();
    inputs=data.usageMetadata?.promptTokenCount??0;
    outputs=Math.max(0,(data.usageMetadata?.totalTokenCount??inputs)-inputs);
    const parsed=JSON.parse(data.candidates[0].content.parts[0].text);
    state='ok';
    return parsed;
  } finally {
    await gate('finish',{id,state,inputs,outputs}).catch(()=>console.warn('Chưa ghi được số token Gemini'));
  }
}
