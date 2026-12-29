'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import HealthPanel from './Health';
import {supabase} from '@/lib/supabase';

const labels = {grade:'Chấm đề',grammar:'Ngữ pháp',communication:'Giao tiếp',lookup:'Tra từ'};
type Usage = {
  users:number; students:number; today:number; minute:number;
  features:{feature:keyof typeof labels;calls:number;members:number;inputs:number;outputs:number;errors:number;pending:number}[];
};
export default function Admin() {
  const [stats,setStats]=useState<Usage|null>(null);
  const [message,setMessage]=useState('Đang kiểm tra quyền truy cập…');
  useEffect(()=>{
    let version=0;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_,session)=>{
      const current=++version;
      setStats(null);
      if(!session) {setMessage('Hãy đăng nhập bằng tài khoản quản trị ở trang học.');return}
      setMessage('Đang tải thống kê…');
      setTimeout(async()=>{
        const {data,error}=await supabase.rpc('ai_usage_admin');
        if(current!==version)return;
        if(error||!data)setMessage(error?'Không tải được thống kê. Hãy thử lại.':'Tài khoản này không có quyền quản trị.');
        else setStats(data);
      },0);
    });
    return ()=>{version++;subscription.unsubscribe()};
  },[]);
  const features=stats?.features??[];
  const cost=features.reduce((sum,f)=>sum+f.inputs*0.30+f.outputs*2.50,0)/1e6;
  return <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
    <div className="flex items-center justify-between text-blue-700">
      <Link href="/">← Tungg203 Deutsch</Link>
      <button onClick={()=>location.reload()}>Làm mới</button>
    </div>
    <h1 className="text-3xl font-bold">Quản trị học tập</h1>
    {!stats ? <p role="status">{message}</p> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[[stats.users,'Tài khoản'],[stats.students,'Người nộp bài · 7 ngày'],[stats.minute+' / 15','Lượt AI · 60 giây'],[stats.today+' / 450','Lượt AI hôm nay']].map(([value,label])=>
          <div key={label} className="rounded-2xl bg-blue-100 p-4"><strong className="block text-2xl">{value}</strong>{label}</div>)}
      </div>
      <HealthPanel/>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold">Gemini · 7 ngày gần nhất</h2>
        {features.length===0 && <p>Chưa phát sinh lượt gọi AI.</p>}
        {features.map(f=><div key={f.feature} className="border-b border-slate-200 pb-3">
          <div className="flex justify-between font-semibold"><span>{labels[f.feature]}</span><span>{f.calls} lượt</span></div>
          <progress aria-label={labels[f.feature]} className="w-full accent-blue-700" max={Math.max(...features.map(row=>row.calls))} value={f.calls}/>
          <p className="text-sm text-slate-600">{f.members} tài khoản · {f.inputs.toLocaleString('vi-VN')} token vào · {f.outputs.toLocaleString('vi-VN')} token ra · {f.errors} lỗi · {f.pending} chưa xác nhận</p>
        </div>)}
        <p className="font-semibold">Chi phí quy đổi theo giá trả phí ≈ {cost.toFixed(5)} USD</p>
        <p className="text-sm text-slate-600">Ước tính từ token đã ghi nhận theo giá Gemini 3.5 Flash-Lite tiêu chuẩn, 0,30 USD đầu vào và 2,50 USD đầu ra mỗi triệu token. Gói miễn phí có thể không phát sinh phí.</p>
      </section>
      <p className="text-sm">Chỉ tính lượt web gửi đến AI, gồm cả lượt lỗi. Ngày mới bắt đầu lúc 0 giờ theo múi giờ Thái Bình Dương của Mỹ. <a className="text-blue-700 underline" href="https://aistudio.google.com/rate-limit">Xem hạn mức thực tế trên Google AI Studio</a></p>
    </>}
  </main>;
}
