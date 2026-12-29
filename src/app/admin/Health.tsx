import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';

type Sample={kind:'new'|'cached'|'grammar';word?:string;ms:number;first?:number;ok:boolean;status?:number};
type Health={
  latest:{ts:string;online:boolean;ms:number}|null;
  batch:{ts:string;samples:Sample[]}|null;
  days:{day:string;lookup:number|null;grammar:number|null;inputs:number;outputs:number;errors:number;total:number}[];
};
const seconds=(n?:number|null)=>n==null?'—':(n/1000).toFixed(2)+' s';
const date=(ts:string)=>new Date(ts).toLocaleString('vi-VN');
const cost=(d:Health['days'][number])=>((d.inputs*.30+d.outputs*2.50)/1e6).toFixed(5);
const rate=(d:Health['days'][number])=>d.total?(100*d.errors/d.total).toFixed(1)+'%':'—';

export default function HealthPanel(){
  const [data,setData]=useState<Health|null>(null);
  const [message,setMessage]=useState('Đang tải số đo…');
  const [now,setNow]=useState(0);
  useEffect(()=>{
    let active=true;
    supabase.rpc('site_health_admin').then(({data,error})=>{
      if(!active)return;
      setNow(Date.now());
      if(error||!data)setMessage('Không tải được báo cáo hiệu năng.');
      else setData(data);
    });
    return ()=>{active=false};
  },[]);
  if(!data)return <p role="status">{message}</p>;
  const {latest,batch,days}=data;
  const today=days[days.length-1];
  const stale=!latest||now-Date.parse(latest.ts)>2*3600000;
  const peak=Math.max(1,...days.flatMap(d=>[d.lookup??0,d.grammar??0]));
  const samples=batch?.samples??[];
  const fresh=samples.filter(s=>s.ok&&s.kind==='new').map(s=>s.ms).sort((a,b)=>a-b);
  const delta=(1-fresh[1]/4455)*100;
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="text-xl font-bold">Hiệu năng website</h2>
      <a className="text-blue-700 underline" href="https://github.com/tungg203/Tungg203-Vokabelntest/actions/workflows/monitor.yml">GitHub Actions ↗</a>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl bg-slate-50 p-3">Trang chủ
        <strong className={'block '+(stale?'text-amber-700':latest.online?'text-emerald-700':'text-red-700')}>
          {stale?'Thiếu số đo gần đây':latest.online?'Hoạt động · '+seconds(latest.ms):'Kiểm tra thất bại'}
        </strong>{latest&&<small>{date(latest.ts)}</small>}
      </div>
      <div className="rounded-xl bg-slate-50 p-3">Lỗi Gemini hôm nay<strong className="block">{rate(today)}</strong><small>{today.errors} lỗi / {today.total} lượt đã kết thúc</small></div>
      <div className="rounded-xl bg-slate-50 p-3">Chi phí AI quy đổi hôm nay<strong className="block">{cost(today)} USD</strong><small>Ước tính theo token</small></div>
    </div>
    <h3 className="font-bold">Đo API {batch?'· '+date(batch.ts):'· Chưa có mẫu'}</h3>
    {samples.map(s=><div className="flex flex-wrap justify-between gap-1 text-sm" key={s.word??s.kind}>
      <span>{s.word??'Kiểm tra ngữ pháp'}{s.kind==='cached'?' · có sẵn':s.kind==='new'?' · tra mới':''}</span>
      {s.ok?<span>{s.first!=null&&'Xem trước '+seconds(s.first)+' · '}Tổng {seconds(s.ms)}</span>:
        <span className="text-red-700">Thất bại {s.status && s.status!==200?'HTTP '+s.status:''}</span>}
    </div>)}
    {fresh.length===3&&<p className="rounded-xl bg-blue-50 p-3 text-sm">Trung vị 3 từ mới {seconds(fresh[1])} · {delta>=0?'giảm':'tăng'} {Math.abs(delta).toFixed(1)}% thời gian so với mẫu cũ Fahrradschlauch (4,455 s). Vị trí máy đo khác nhau.</p>}
    <h3 className="font-bold">7 ngày · Trung vị thời gian trả kết quả</h3>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm tabular-nums">
        <thead><tr><th>Ngày</th><th className="text-blue-700">Tra mới</th><th className="text-teal-700">Ngữ pháp</th><th>Lỗi AI</th><th>≈ USD</th></tr></thead>
        <tbody>{days.map(d=><tr key={d.day} className="border-t border-slate-100">
          <td>{d.day.slice(5).split('-').reverse().join('/')}</td>
          {(['lookup','grammar'] as const).map(k=><td key={k} className="w-1/4 py-2 pr-2">{seconds(d[k])}
            <div className="h-1.5 rounded bg-slate-100"><div className={'h-full rounded '+(k==='lookup'?'bg-blue-600':'bg-teal-600')} style={{width:100*(d[k]??0)/peak+'%'}}/></div>
          </td>)}
          <td>{rate(d)}</td><td>{cost(d)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="text-xs text-slate-600">Trang chủ được kiểm tra mỗi giờ. API được đo hằng ngày khoảng 15:17 giờ Việt Nam từ GitHub. Biểu đồ chỉ tính mẫu thành công, bỏ qua từ có sẵn. Dấu — là chưa có dữ liệu. Lượt đo AI được tính vào hạn mức.</p>
  </section>;
}
