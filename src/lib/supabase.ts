import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/rest\/v1\/?$/, '');
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');

export async function aiHeaders() {
  const {data:{session}} = await supabase.auth.getSession();
  const headers = new Headers({'Content-Type':'application/json'});
  if (session) headers.set('Authorization','Bearer '+session.access_token);
  return headers;
}

export function exactAnswer(answer:string, expected?:string) {
  const clean = (s:string) => s.normalize('NFC').trim().replace(/\s+/g,' ');
  return Boolean(expected && clean(answer) === clean(expected));
}
