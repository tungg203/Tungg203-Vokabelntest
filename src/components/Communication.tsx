'use client';

import { useEffect, useRef, useState } from 'react';
import { loadGroup, originalLesson, originals, type Group, type Lesson } from '@/lib/communication';
import { activities } from '@/lib/scenes';
import { supabase, aiHeaders, exactAnswer } from '@/lib/supabase';

type Props = {
  userId?: string;
  speak: (text: string) => void;
  refresh: (id: string) => void;
};

type Result = {
  feedback: string;
  recommended_answer: string;
  score: number;
  status: string;
  nextTurn?: string;
};

type Recognition = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: () => void;
};

function Microphone({ onText }: { onText: (text: string) => void }) {
  const mic = useRef<Recognition | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => {
    const current = mic.current;
    mic.current = null;
    current?.abort();
  }, []);

  function record() {
    if (mic.current) {
      mic.current.abort();
      return;
    }
    const browser = window as Window & Partial<Record<'SpeechRecognition' | 'webkitSpeechRecognition', new () => Recognition>>;
    const Voice = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Voice) return setError('Trình duyệt chưa hỗ trợ nhận giọng nói. Bạn có thể gõ câu trả lời.');
    setError('');
    try {
      const voice = new Voice();
      mic.current = voice;
      voice.lang = 'de-DE';
      voice.onresult = e => {
        if (mic.current === voice) onText(e.results[0][0].transcript);
      };
      voice.onend = () => {
        if (mic.current === voice) {
          mic.current = null;
          setActive(false);
        }
      };
      voice.onerror = () => setError('Chưa nhận được giọng nói. Hãy kiểm tra quyền micro hoặc nhập bằng bàn phím.');
      voice.start();
      setActive(true);
    } catch {
      mic.current = null;
      setError('Không mở được micro. Hãy nhập bằng bàn phím.');
    }
  }

  return <>
    <button type="button" className="talk-link" aria-pressed={active} onClick={record}>{active ? 'Dừng nghe' : 'Dùng micro'}</button>
    {error && <span role="alert" className="text-sm text-rose-700">{error}</span>}
  </>;
}

const button = 'rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50';
const outline = 'rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold hover:bg-blue-50';

export default function Communication({ userId, speak, refresh }: Props) {
  const [mode, setMode] = useState(0);
  const [level, setLevel] = useState('');
  const [index, setIndex] = useState(0);
  const [review, setReview] = useState(false);
  const [warning, setWarning] = useState('');
  const [busy, setBusy] = useState(false);
  const storageKey = 'tungg203:practice:' + (userId ?? 'guest');

  const [mistakes, setMistakes] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      return Array.isArray(stored) ? stored.filter(item => typeof item === 'string') : [];
    } catch {
      return [];
    }
  });

  const [catalog,setCatalog] = useState<Group[] | null>(null);
  const [topic,setTopic] = useState('');
  const [retry,setRetry] = useState(0);
  const [batch,setBatch] = useState<{key:string; rows:Lesson[]}>();
  useEffect(() => {
    const controller = new AbortController();
    supabase.from('communication_catalog').select('*').order('first_position')
      .abortSignal(controller.signal).then(({data}) => {
        if (!controller.signal.aborted) setCatalog(data ?? []);
      });
    return () => controller.abort();
  }, [retry]);

  const groups = catalog?.length ? catalog.filter(g => g.activity === mode) : originals;
  const selected = groups.filter(g => (!level || g.level === level) && (!topic || topic === g.topic));
  const positions = selected.flatMap(g => Array.from({length:g.total},(_,i) => g.first_position+i));
  const keyOf = (p:number) => mode + '/' + (originals[p-1]?.topic ?? p);
  const savedKeys = new Set(mistakes);
  const missed = positions.filter(p => savedKeys.has(keyOf(p)));
  const list = review ? missed : positions;
  const position = list[index] ?? list[0];
  const current = selected.find(g => position >= g.first_position && position < g.first_position + g.total);
  const currentTopic = current?.topic;
  const currentLevel = current?.level;
  const batchKey = [mode,currentLevel,currentTopic,retry].join('/');
  const remote = position > originals.length;
  useEffect(() => {
    if (!remote || !currentTopic || !currentLevel) return;
    const controller = new AbortController();
    loadGroup(mode,currentTopic,currentLevel,controller.signal)
      .then(rows => { if (!controller.signal.aborted) setBatch({key:batchKey,rows}); })
      .catch(() => { if (!controller.signal.aborted) setBatch({key:batchKey,rows:[]}); });
    return () => controller.abort();
  }, [remote,mode,currentTopic,currentLevel,batchKey]);

  const scene = remote ? batch?.key === batchKey && batch.rows.find(r => r.position === position)
    : originalLesson(mode,position);
  const lessonKey = keyOf(position);
  function updateReview(wrong: boolean) {
    if (wrong === mistakes.includes(lessonKey)) return;
    const next = wrong ? [...mistakes, lessonKey] : mistakes.filter(key => key !== lessonKey);
    setMistakes(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setWarning('Danh sách ôn tập chỉ được giữ đến khi bạn rời trang.');
    }
  }
  function changeFilter() {
    setTopic('');
    setReview(false);
    setIndex(0);
    setWarning('');
  }
  return <section className="space-y-5">
    <div className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-2 sm:grid-cols-3">
      {activities.map((name,i) => <button key={name} disabled={busy} aria-pressed={mode === i}
        className="rounded-xl px-3 py-3 font-semibold text-slate-700 hover:bg-blue-50 aria-pressed:bg-blue-700 aria-pressed:text-white"
        onClick={() => {setMode(i); changeFilter();}}>{name}</button>)}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <select aria-label="Trình độ giao tiếp" className={outline} disabled={busy} value={level}
        onChange={e => {setLevel(e.target.value); changeFilter();}}>
        <option value="">Tất cả trình độ</option>
        {Array.from(new Set(originals.map(s => s.level))).map(l => <option key={l}>{l}</option>)}
      </select>
      <select aria-label="Chủ đề giao tiếp" className={outline + ' max-w-full'} disabled={busy} value={topic}
        onChange={e => {setTopic(e.target.value); setIndex(0); setReview(false); setWarning('');}}>
        <option value="">Tất cả chủ đề</option>
        {groups.filter(g => !level || g.level === level).map(g =>
          <option key={g.topic} value={g.topic}>{g.topic} ({g.total})</option>)}
      </select>
      {!!list.length && <span className="text-sm text-slate-600">Bài {index+1} / {list.length}</span>}
      <button className="talk-link" disabled={busy} onClick={() => {
        setIndex((index + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length);
        setWarning('');
      }} hidden={list.length < 2}>Đổi bài ngẫu nhiên</button>
      <button className={outline + ' sm:ml-auto'} disabled={busy} aria-pressed={review}
        onClick={() => {setReview(!review); setIndex(0);}}>
        {review ? 'Tất cả bài' : 'Ôn câu sai (' + missed.length + ')'}
      </button>
    </div>
    {warning && <p role="alert" className="text-rose-700">{warning}</p>}
    {catalog?.length === 0 && <p role="alert">Đang dùng bộ bài có sẵn. <button className="talk-link" onClick={() => setRetry(retry+1)}>Tải lại kho bài</button></p>}
    {remote && !scene ? batch?.key !== batchKey ? <p role="status">Đang tải bài…</p> :
      <p role="alert">Không tải được bài. <button className="talk-link" onClick={() => setRetry(retry+1)}>Thử lại</button></p>
      : !scene ? <p className="rounded-xl bg-white p-8 text-center">Bạn chưa có câu cần ôn trong nhóm này.</p> :
      <Exercise key={lessonKey + review} scene={scene} mode={mode} speak={speak} busy={busy} setBusy={setBusy}
        review={review} remaining={list.length} onNext={(remove) => {
          if (remove) updateReview(false);
          setIndex(remove ? (index < list.length - 1 ? index : 0) : (index + 1) % list.length);
          setWarning('');
        }}
        onScore={async score => {
          if (score < 0.75) updateReview(true);
          else if (!review) updateReview(false);
          if (!userId) return;
          try {
            const {error} = await supabase.from('test_results').insert({
              user_id:userId, level_filter:scene.level, pos_filter:activities[mode] + ' · ' + scene.topic,
              total_questions:1, score,
            });
            if (error) throw error;
            refresh(userId);
          } catch {
            setWarning('Đã chấm câu nhưng không thể lưu điểm vào lịch sử.');
          }
        }}/>
    }
    <p className="text-center text-sm text-slate-600">Câu cần ôn được lưu trên trình duyệt này. {userId ? 'Mỗi lượt chấm được tính là một bài một câu.' : 'Đăng nhập để lưu điểm vào lịch sử.'}</p>
  </section>;
}

function Exercise({ scene, mode, speak, busy, setBusy, onScore, onNext, review, remaining }: {
  scene: Lesson; mode: number; speak: Props['speak']; busy: boolean; setBusy: (value:boolean) => void;
  onScore: (score:number) => Promise<void>; onNext: (remove:boolean) => void; review:boolean; remaining:number;
}) {
  const [answer,setAnswer] = useState('');
  const [result,setResult] = useState<Result | null>(null);
  const [error,setError] = useState('');
  const [hint,setHint] = useState(false);
  const [sample,setSample] = useState(false);
  const [turns,setTurns] = useState<string[]>([]);
  const [passed,setPassed] = useState(false);
  const dialogue = mode === 2;
  const followUp = turns.length > 0;
  const [pattern, usage, example, meaning, exercise, solution] = scene.payload;
  const [task, clue, model] = mode === 0 ? scene.payload :
    mode === 1 ? [exercise,pattern,solution] : scene.payload.slice(1);
  const prompt = followUp ? 'Trả lời câu hỏi tiếp theo theo ngữ cảnh.' : task;
  const hear = (text:string) => <button type="button" className="talk-link" onClick={() => speak(text)}>Nghe câu</button>;

  async function check() {
    if (!answer.trim() || busy || result) return;
    setBusy(true);
    setError('');
    try {
      if (!followUp && exactAnswer(answer,model)) {
        setResult({status:'Đúng',score:1,feedback:'Khớp đáp án mẫu.',recommended_answer:model});
        setPassed(true);
        await onScore(1);
        return;
      }
      const res = await fetch('/api/grade', {
        method:'POST', headers:await aiHeaders(),
        body:JSON.stringify({activity: dialogue ? 'dialogue' : 'sentence', items:[{
          questionNumber:1, level:scene.level, type:activities[mode], topic:scene.topic,
          prompt, pattern:mode === 1 ? pattern : undefined,
          conversation:dialogue ? [scene.payload[0], ...turns] : undefined,
          referenceAnswer:followUp ? undefined : model, userAnswer:answer.trim(),
        }]}),
      });
      if (!res.ok) {
        setError((await res.json()).error || 'Chưa chấm được. Hãy thử lại.');
        return;
      }
      const grade = (await res.json()).results?.[0];
      if (!grade || ![0,0.5,0.75,1].includes(grade.score) || typeof grade.feedback !== 'string' ||
        typeof grade.status !== 'string' || typeof grade.recommended_answer !== 'string' ||
        (grade.nextTurn != null && typeof grade.nextTurn !== 'string')) throw new Error();
      setResult(grade);
      setPassed(grade.score >= 0.75);
      await onScore(grade.score);
    } catch {
      setError('Chưa chấm được. Câu trả lời vẫn còn, bạn có thể thử lại hoặc xem gợi ý.');
    } finally {
      setBusy(false);
    }
  }

  return <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
    <div className="flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-blue-100 px-3 py-1 font-bold text-blue-900">{scene.level}</span>
      <h2 className="font-bold">{scene.topic}</h2>
      {dialogue && <span className="ml-auto text-sm">Lượt {1 + turns.length/2} / 3</span>}
    </div>
    {mode === 1 && <div className="space-y-3 rounded-xl bg-teal-50 p-5">
      <h3 lang="de" className="text-2xl font-bold text-teal-900">{pattern}</h3>
      <p>{usage}</p>
      <p className="border-t border-teal-200 pt-3"><strong lang="de">{example}</strong> {hear(example)}</p>
      <p>{meaning}</p>
    </div>}
    {dialogue && <div className="space-y-3">
      {[scene.payload[0], ...turns].map((text,i) => <div key={i} className={'w-fit max-w-[92%] rounded-2xl px-5 py-3 ' + (i%2 ? 'ml-auto bg-blue-700 text-white' : 'bg-blue-50')}>
        <span lang="de" className="text-lg font-semibold">{text}</span> {i%2 === 0 && hear(text)}
      </div>)}
    </div>}
    <div>
      <p className="mb-2 text-sm font-semibold text-blue-700">{dialogue ? 'Đến lượt bạn' : mode === 1 ? 'Dịch theo mẫu vừa học' : 'Dịch sang tiếng Đức'}</p>
      <h3 className="text-xl font-semibold sm:text-2xl">{prompt}</h3>
    </div>
    <div className="flex flex-wrap items-center gap-4">
      {!followUp && <button className="talk-link" aria-expanded={hint} onClick={() => setHint(!hint)}>{hint ? 'Ẩn gợi ý' : 'Xem gợi ý'}</button>}
      {!followUp && !result && <button className="talk-link" aria-expanded={sample} onClick={() => setSample(!sample)}>{sample ? 'Ẩn câu mẫu' : 'Xem câu mẫu'}</button>}
      {dialogue && !busy && !result && <Microphone onText={text => setAnswer(prev => (prev + ' ' + text).trim().slice(0,500))}/>}
    </div>
    {hint && !followUp && <p className="rounded-xl bg-amber-50 p-4">{clue}</p>}
    {sample && !followUp && !result && <p className="rounded-xl bg-blue-50 p-4"><span lang="de">{model}</span> {hear(model)}</p>}
    <textarea lang="de" aria-label="Câu trả lời tiếng Đức" rows={3} maxLength={500}
      className="w-full rounded-xl border border-slate-300 p-4 text-lg" placeholder="Viết câu trả lời bằng tiếng Đức…"
      value={answer} readOnly={busy || !!result} onChange={e => setAnswer(e.target.value)}/>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {result && <div role="status" className={'space-y-2 rounded-xl p-5 ' + (result.score >= 0.75 ? 'bg-emerald-50' : 'bg-amber-50')}>
      <strong>{result.status} · {result.score * 100}/100</strong>
      <p>{result.feedback}</p>
      <p><strong lang="de">{result.recommended_answer}</strong> {hear(result.recommended_answer)}</p>
    </div>}
    <div className="flex flex-wrap gap-3">
      {!result ? <button className={button} disabled={busy || !answer.trim()} onClick={check}>{busy ? 'Đang chấm…' : 'Chấm câu'}</button> :
        <>
          {dialogue && turns.length < 4 && <button className={button} disabled={busy} onClick={() => {
            const next = result.nextTurn?.trim() || (followUp ? 'Noch etwas?' : 'Wie bitte? Noch einmal, bitte.');
            setTurns([...turns,answer,next]); setAnswer(''); setResult(null); setHint(false); setSample(false);
          }}>Tiếp tục hội thoại</button>}
          <button className={outline} disabled={busy} onClick={() => {setResult(null); setSample(false);}}>Sửa và thử lại</button>
        </>}
      <button className={outline + ' sm:ml-auto'} disabled={busy} onClick={() => {
        setAnswer(''); setTurns([]); setResult(null); setError(''); setSample(false); setHint(false); setPassed(false);
        onNext(review && passed);
      }}>{review && passed ? 'Đã ôn xong' : remaining === 1 ? 'Làm lại' : 'Bài tiếp theo →'}</button>
    </div>
  </article>;
}
