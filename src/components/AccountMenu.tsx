'use client';

import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export type Attempt = {
  id: string;
  level_filter: string;
  pos_filter: string;
  total_questions: number;
  score: number;
  created_at: string;
};

export type Bookmark = { german: string; vietnamese: string };
export type StudyData = {
  history: Attempt[];
  known: string[];
  saved: Bookmark[];
  toggle: (word: Bookmark) => void;
  speak: (word: string) => void;
  status: string;
};

const sections = [
  ['👤', 'Hồ sơ cá nhân'], ['📊', 'Thống kê học tập'], ['📚', 'Sổ từ vựng của tôi'],
  ['📝', 'Lịch sử làm bài'], ['🔥', 'Chuỗi ngày học'], ['⚙️', 'Cài đặt'],
];
const dateOptions = { timeZone: 'Asia/Ho_Chi_Minh' };
const day = new Intl.DateTimeFormat('sv-SE', dateOptions);
const time = new Intl.DateTimeFormat('vi-VN', { ...dateOptions, dateStyle: 'short', timeStyle: 'short' });

function Streak({ history }: { history: Attempt[] }) {
  const days = new Set(history.map(item => day.format(new Date(item.created_at))));
  const today = Date.parse(day.format(new Date()));
  const dateAt = (offset: number) => new Date(today - offset * 86400000);
  const active = (offset: number) => days.has(day.format(dateAt(offset)));
  const start = active(0) ? 0 : 1;
  let streak = 0;
  while (active(start + streak)) streak++;
  return <>
    <div className="rounded-xl bg-orange-50 p-5 text-center text-orange-900">
      <strong className="block text-3xl">🔥 {streak} ngày</strong>
      {active(0) ? 'Bạn đã hoàn thành bài hôm nay!' : 'Nộp một bài hôm nay để tiếp tục chuỗi.'}
    </div>
    <div className="my-5 grid grid-cols-7 gap-1 text-center text-xs">
      {[6,5,4,3,2,1,0].map(i => <div key={i} className="rounded-lg bg-slate-50 py-3">
        {day.format(dateAt(i)).slice(5).split('-').reverse().join('/')}
        <div className="mt-2 text-lg">{active(i) ? '🔥' : '–'}</div>
      </div>)}
    </div>
    Mỗi ngày có kết quả luyện đề, Lückentext hoặc giao tiếp được lưu sẽ tính một lần, theo giờ Việt Nam.
  </>;
}

function StudyPanel({ section, user, data, name }: {
  section: number; user: User; data: StudyData; name: string;
}) {
  const { history, known, saved, toggle, speak, status } = data;
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(20);
  if (section === 0 || section === 5) {
    const profile = section === 0;
    return <form className="space-y-4" onSubmit={async e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const value = String(form.get('value')).trim();
      if (!value) return setNotice('Vui lòng nhập tên hiển thị.');
      setBusy(true);
      setNotice('');
      try {
        const result = await supabase.auth.updateUser({ data: profile ? { display_name: value } : { speech_rate: Number(value) } });
        setNotice(result.error ? 'Không thể lưu. Hãy thử lại.' : 'Đã lưu thay đổi.');
      } finally {
        setBusy(false);
      }
    }}>
      {profile ? <>
        <p className="break-all">{user.email}</p>
        <p>Tham gia từ {new Date(user.created_at).toLocaleDateString('vi-VN', dateOptions)}</p>
        <label className="block">Tên hiển thị
          <input className="mt-2 w-full rounded-lg border border-slate-300 p-3" name="value" required maxLength={50} defaultValue={name}/>
        </label>
      </> : <label className="block">Tốc độ phát âm tiếng Đức
        <select name="value" className="mt-2 w-full rounded-lg border border-slate-300 p-3" defaultValue={user.user_metadata.speech_rate ?? 0.95}>
          <option value="0.7">Chậm</option><option value="0.95">Bình thường</option><option value="1.2">Nhanh</option>
        </select>
      </label>}
      <button disabled={busy} className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white">{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
      <p role="status">{notice}</p>
    </form>;
  }
  if (status && section !== 2) return <p>{status}</p>;
  if (section === 4) return <Streak history={history}/>;
  if (section === 1) {
    const total = history.reduce((sum, item) => sum + item.total_questions, 0);
    const score = history.reduce((sum, item) => sum + Number(item.score), 0);
    return <div className="grid grid-cols-2 gap-3">
      {[[history.length,'Bài đã nộp'], [total,'Câu trong đề'], [total ? Math.round(score/total*100)+'%' : '–','Tỷ lệ điểm đạt được'], [known.length,'Từ đã thuộc']].map(([n,label]) =>
        <div key={label} className="rounded-xl bg-blue-50 p-4"><strong className="block text-3xl text-blue-800">{n}</strong>{label}</div>)}
    </div>;
  }
  if (section === 2) {
    const words = new Map(known.map(word => [word, '']));
    saved.forEach(item => words.set(item.german, item.vietnamese));
    const matches = [...words].filter(pair => pair.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    return <>
      <p className="mb-3 text-slate-600">Từ đã thuộc đồng bộ theo tài khoản. Từ lưu từ Tra cứu chỉ có trên trình duyệt này.</p>
      {status && <p>{status}</p>}
      <input type="search" placeholder="Tìm trong sổ từ…" className="mb-2 w-full rounded-lg border border-slate-300 p-3" value={query} onChange={e => setQuery(e.target.value)}/>
      {!matches.length && <p>{words.size ? 'Không tìm thấy từ.' : 'Hãy lưu từ khi tra cứu hoặc đánh dấu đã thuộc trên Flashcard.'}</p>}
      {matches.map(([word, meaning]) => <div key={word} className="study-row">
        <div><strong>{word}</strong><div>{meaning}</div>{known.includes(word) && <small>✓ Đã thuộc</small>}</div>
        <button onClick={() => speak(word)}>Nghe</button>
        {saved.some(item => item.german === word) && <button onClick={() => toggle({ german: word, vietnamese: meaning })}>Bỏ lưu</button>}
      </div>)}
    </>;
  }
  return <>
    {!history.length && <p>Bạn chưa nộp bài nào.</p>}
    {history.slice(0,limit).map(item => <div key={item.id} className="study-row">
      <div>{item.level_filter === 'ALL' ? 'Mọi trình độ' : item.level_filter} · {item.pos_filter.replace('ALL','Mọi loại từ')}
        <div className="text-xs text-slate-500">{time.format(new Date(item.created_at))}</div>
      </div>
      <strong>{item.score} / {item.total_questions}</strong>
    </div>)}
    {limit < history.length && <button className="mt-3 text-blue-700" onClick={() => setLimit(limit+20)}>Xem thêm</button>}
  </>;
}

export default function AccountMenu({ user, data }: { user: User; data: StudyData }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const meta = user.user_metadata;
  const name = [meta.display_name, meta.full_name, meta.name, user.email?.split('@')[0]].find(v => typeof v === 'string' && v.trim()) || 'Học viên';
  const photo = meta.avatar_url || meta.picture;
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  return <div ref={root} className="relative" onKeyDown={e => {
    if (open && e.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
  }}>
    <button ref={trigger} className="flex items-center gap-2 rounded-full p-1 text-sm font-semibold hover:bg-blue-50" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-blue-100 text-blue-800">
        {typeof photo === 'string' && photo.startsWith('https://') && !failed ?
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" width={36} height={36} referrerPolicy="no-referrer" onError={() => setFailed(true)}/> : name[0].toUpperCase()}
      </span>
      <span className="max-w-[26vw] truncate sm:max-w-36">{name}</span>⌄
    </button>
    {open && <div className="account-list">
      {sections.map(([icon,title], i) => <button key={title} onClick={() => {
        setSection(i);
        setOpen(false);
        dialog.current?.showModal();
      }}><span aria-hidden="true">{icon}</span>{title}</button>)}
      <button className="border-t border-slate-200 text-red-700" onClick={async () => {
        const {error} = await supabase.auth.signOut({ scope: 'local' });
        setLogoutError(Boolean(error));
      }}>🚪 Đăng xuất</button>
      {logoutError && <p>Đăng xuất thất bại. Vui lòng thử lại.</p>}
    </div>}
    <dialog ref={dialog} className="account-dialog" aria-labelledby="account-title" onClose={() => { setSection(null); trigger.current?.focus(); }}>
      {section !== null && <>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="account-title" className="text-xl font-bold">{sections[section].join(' ')}</h2>
        <button className="rounded-full bg-slate-100 px-3 py-1 text-xl" aria-label="Đóng" onClick={() => dialog.current?.close()}>×</button>
      </div>
      <StudyPanel key={section} section={section} name={name} user={user} data={data}/>
      </>}
    </dialog>
  </div>;
}
