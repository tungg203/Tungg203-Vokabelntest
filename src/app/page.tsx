'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import type { Attempt as TestHistoryItem, Bookmark } from '@/components/AccountMenu';
import AuthBar from '@/components/AuthBar';
import Communication from '@/components/Communication';
import { supabase, aiHeaders, exactAnswer } from '@/lib/supabase';
import { remember, studyRequest } from '@/lib/studyRequest';

type VocabItem = {
  id: number;
  level: string;
  pos: string;
  german: string;
  form2: string;
  form3: string;
  vietnamese: string;
  example: string;
  note: string;
};

type Question = {
  questionNumber: number;
  questionType?: 'lueckentext' | 'standard';
  typeLabel: string;
  prompt: string;
  expectedAnswer?: string;
  maskedSentence?: string;
  vocab: VocabItem;
};

type GradeResult = {
  questionNumber: number;
  status: 'Đúng' | 'Chấp nhận' | 'Gần đúng' | 'Sai';
  score: number;
  feedback: string;
  recommended_answer: string;
};

type GrammarErrorDetail = {
  original: string;
  correction: string;
  rule: string;
  explanation: string;
};

type GrammarCheckResult = {
  is_correct: boolean;
  overall_assessment: string;
  corrected_text: string;
  natural_alternative: string;
  errors: GrammarErrorDetail[];
  summary_note: string;
};

type AppMode = 'exam' | 'lueckentext' | 'flashcard' | 'lookup' | 'grammar' | 'communication';

const LEVELS = ['ALL', 'A1', 'A2', 'B1', 'B1+', 'B2'];
const POS_LIST = [
  'ALL',
  'Nomen',
  'Verben',
  'Adjektive',
  'Adverbien',
  'Präpositionen',
  'Konjunktionen',
  'Komposita',
  'Feste Verbindungen',
];

const STATUS_STYLE: Record<string, string> = {
  'Đúng': 'bg-emerald-50 border-emerald-300 text-emerald-900',
  'Chấp nhận': 'bg-sky-50 border-sky-300 text-sky-900',
  'Gần đúng': 'bg-amber-50 border-amber-300 text-amber-900',
  'Sai': 'bg-rose-50 border-rose-300 text-rose-900',
};

const LEVEL_CARD_STYLE: Record<string, { badge: string; frontBorder: string; backBorder: string }> = {
  A1: {
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    frontBorder: 'border-emerald-300 bg-white',
    backBorder: 'border-emerald-400 bg-emerald-50',
  },
  A2: {
    badge: 'bg-sky-100 text-sky-900 border-sky-300',
    frontBorder: 'border-sky-300 bg-white',
    backBorder: 'border-sky-400 bg-sky-50',
  },
  B1: {
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    frontBorder: 'border-amber-300 bg-white',
    backBorder: 'border-amber-400 bg-amber-50',
  },
  'B1+': {
    badge: 'bg-orange-100 text-orange-900 border-orange-300',
    frontBorder: 'border-orange-300 bg-white',
    backBorder: 'border-orange-400 bg-orange-50',
  },
  B2: {
    badge: 'bg-violet-100 text-violet-900 border-violet-300',
    frontBorder: 'border-violet-300 bg-white',
    backBorder: 'border-violet-400 bg-violet-50',
  },
};

const CHUNK_SIZE = 10;

export default function VokabelntestPage() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<AppMode>('exam');

  const [level, setLevel] = useState('ALL');
  const [pos, setPos] = useState('ALL');
  const [count, setCount] = useState(10);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gradingProgress, setGradingProgress] = useState('');
  const [results, setResults] = useState<Record<number, GradeResult> | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // State cho chế độ Flashcard & đồng bộ Supabase
  const [flipped, setFlipped] = useState(false);
  const [masteredWords, setMasteredWords] = useState<string[]>([]);
  const [testHistory, setTestHistory] = useState<TestHistoryItem[]>([]);

  // State cho chế độ Tra cứu qua Gemini & tự lưu DB
  const [lookupQuery, setLookupQuery] = useState('');
  const wordCache = useRef(new Map<string,VocabItem>());
  const grammarCache = useRef(new Map<string,GrammarCheckResult>());
  const [wordPreview,setWordPreview] = useState('');
  const [grammarPreview,setGrammarPreview] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupItem, setLookupItem] = useState<VocabItem | null>(null);
  const [lookupDbStatus, setLookupDbStatus] = useState<'inserted' | 'exists' | null>(null);

  // State cho chế độ Kiểm tra ngữ pháp
  const [grammarInput, setGrammarInput] = useState('');
  const [grammarLoading, setGrammarLoading] = useState(false);
  const [grammarResult, setGrammarResult] = useState<GrammarCheckResult | null>(null);
  const [copiedCorrected, setCopiedCorrected] = useState(false);

  const currentQ = questions[currentIdx];
  const isQuizMode = mode === 'exam' || mode === 'lueckentext';
  const showGeneratorBar = mode === 'exam' || mode === 'lueckentext' || mode === 'flashcard';

  const [saved, setSaved] = useState<Bookmark[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [progressStatus, setProgressStatus] = useState('');
  const account = useRef<string | null>(null);
  const request = useRef(0);

  const loadUserProgress = useCallback(async (userId: string) => {
    if (account.current !== userId) return;
    const version = ++request.current;
    setProgressStatus('Đang tải tiến độ…');
    const attempts: TestHistoryItem[] = [];
    const words: string[] = [];
    const size = 500;
    try {
      for (;;) {
        const { data, error } = await supabase.from('test_results')
          .select('id, level_filter, pos_filter, total_questions, score, created_at')
          .eq('user_id', userId).order('created_at', { ascending: false }).order('id')
          .range(attempts.length, attempts.length + size - 1);
        if (version !== request.current) return;
        if (error) throw error;
        attempts.push(...data);
        if (data.length < size) break;
      }
      setTestHistory(attempts);
      for (;;) {
        const { data, error } = await supabase.from('flashcard_progress')
          .select('german_word').eq('user_id', userId).eq('status', 'known')
          .order('german_word').range(words.length, words.length + size - 1);
        if (version !== request.current) return;
        if (error) throw error;
        words.push(...data.map(item => item.german_word));
        if (data.length < size) break;
      }
      setMasteredWords(words);
      setProgressStatus('');
    } catch {
      if (version === request.current) setProgressStatus('Không tải được đầy đủ tiến độ. Hãy tải lại trang.');
    }
  }, []);

  const handleUserChange = useCallback((nextUser: User | null) => {
    setUser(nextUser);
    const id = nextUser?.id ?? null;
    const size = nextUser?.user_metadata.default_count;
    if (account.current !== id || [5,10,15,20].includes(size)) setCount([5,10,15,20].includes(size) ? size : 10);
    if (account.current === id) return;
    account.current = id;
    grammarCache.current = new Map();
    setGrammarInput('');
    setGrammarResult(null);
    setGrammarPreview('');
    request.current++;
    setMasteredWords([]);
    setTestHistory([]);
    setProgressStatus('');
    setSaved([]);
    setSyncError('');
    setSyncing(Boolean(id));
    if (!id) return;
    void loadUserProgress(id);
    void (async () => {
      try {
        const key = 'tungg203:words:' + id;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(list) && list.length) {
          const rows = list.map(({german,vietnamese}:Bookmark) => ({user_id:id,german,vietnamese}));
          const {error} = await supabase.from('study_bookmarks').upsert(rows,{onConflict:'user_id,german',ignoreDuplicates:true});
          if (error) throw error;
          localStorage.removeItem(key);
        }
        const items:Bookmark[] = [];
        for (;;) {
          const {data,error} = await supabase.from('study_bookmarks').select('german,vietnamese')
            .eq('user_id',id).order('created_at',{ascending:false}).order('german')
            .range(items.length,items.length+499);
          if (account.current !== id) return;
          if (error) throw error;
          items.push(...data);
          if (data.length < 500) break;
        }
        setSaved(items);
      } catch {
        if (account.current === id) setSyncError('Không đồng bộ được sổ từ. Hãy tải lại trang.');
      } finally {
        if (account.current === id) setSyncing(false);
      }
    })();
  }, [loadUserProgress]);

  const toggleBookmark = async ({ german, vietnamese }: Bookmark) => {
    if (!user || syncing) return;
    const remove = saved.some(w => w.german === german);
    setSyncing(true);
    setSyncError('');
    try {
      const table = supabase.from('study_bookmarks');
      const {error} = remove
        ? await table.delete().eq('user_id',user.id).eq('german',german)
        : await table.insert({user_id:user.id,german,vietnamese});
      if (error) throw error;
      if (account.current === user.id) setSaved(remove ? saved.filter(w => w.german !== german) : [{german,vietnamese},...saved]);
    } catch {
      if (account.current === user.id) setSyncError('Không lưu được thay đổi. Hãy thử lại.');
    } finally {
      if (account.current === user.id) setSyncing(false);
    }
  };

  const switchMode = (nextMode: AppMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setErrorMsg('');
    setFlipped(false);

    // Xóa bộ đề cũ nếu chuyển giữa "Làm bài test" và "Lückentext" để tránh lẫn dạng đề
    if (
      (mode === 'exam' && nextMode === 'lueckentext') ||
      (mode === 'lueckentext' && nextMode === 'exam')
    ) {
      setQuestions([]);
      setAnswers({});
      setResults(null);
      setCurrentIdx(0);
    }
  };

  const speakGerman = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = user?.user_metadata.speech_rate ?? 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Phím tắt bàn phím khi ở chế độ Flashcard (Space: lật thẻ, Trái/Phải: chuyển thẻ)
  useEffect(() => {
    if (mode !== 'flashcard' || questions.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open], .account-list')) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFlipped(false);
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFlipped(false);
        setCurrentIdx((i) => Math.max(0, i - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, questions.length]);

  const handleGenerateExam = async () => {
    setLoading(true);
    setErrorMsg('');
    setResults(null);
    setAnswers({});
    setCurrentIdx(0);
    setGradingProgress('');
    setFlipped(false);

    try {
      const apiMode = mode === 'lueckentext' ? 'lueckentext' : 'standard';
      const params = new URLSearchParams({
        level,
        pos,
        count: String(count),
        mode: apiMode,
      });
      const res = await fetch(`/api/vocab?${params.toString()}`);
      const rawText = await res.text();
      if (!rawText) throw new Error('Máy chủ trả về dữ liệu đề rỗng.');
      const data = JSON.parse(rawText);

      if (!res.ok) throw new Error(data.error || 'Lỗi tải đề');
      setQuestions(data.questions || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLookupWord = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = lookupQuery.trim().normalize('NFC').replace(/\s+/g,' ');
    if (!q || lookupLoading) return;

    setErrorMsg('');
    const key=q.toLowerCase();
    const hit=wordCache.current.get(key);
    if(hit){
      setLookupItem(hit);
      setLookupDbStatus('exists');
      return;
    }
    setLookupItem(null);
    setLookupLoading(true);

    try {
      const data = await studyRequest('/api/vocab-lookup',{query:q},setWordPreview);
      if (!data.vocab?.german || !data.vocab.vietnamese) throw new Error('Từ điển chưa trả đủ dữ liệu.');
      remember(wordCache.current,key,data.vocab);
      setLookupItem(data.vocab);
      setLookupDbStatus(data.dbStatus);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLookupLoading(false);
      setWordPreview('');
    }
  };

  const handleCheckGrammar = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = grammarInput.trim();
    if (!text || grammarLoading) return;

    setErrorMsg('');
    setCopiedCorrected(false);
    const cache=grammarCache.current;
    const hit=cache.get(text);
    if(hit) {
      setGrammarResult(hit);
      return;
    }
    setGrammarResult(null);
    setGrammarLoading(true);

    try {
      const data=await studyRequest('/api/grammar-check',{text},value=>{
        if(cache===grammarCache.current) setGrammarPreview(value);
      });
      if(cache!==grammarCache.current) return;
      if(!data.corrected_text || !Array.isArray(data.errors)) throw new Error('Chưa nhận đủ kết quả.');
      remember(cache,text,data);
      setGrammarResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setGrammarLoading(false);
      setGrammarPreview('');
    }
  };

  const handleCopyText = async (text: string) => {
    if (!text || typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(text);
    setCopiedCorrected(true);
    setTimeout(() => setCopiedCorrected(false), 2000);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMsg('');
    setGradingProgress('');

    try {
      const map: Record<number, GradeResult> = {};
      const answeredPayload: Array<{
        questionNumber: number;
        level: string;
        pos: string;
        type: string;
        prompt: string;
        referenceAnswer: string;
        userAnswer: string;
      }> = [];

      for (const q of questions) {
        const userAnswer = (answers[q.questionNumber] || '').trim();
        const isLuecke = q.questionType === 'lueckentext' || q.typeLabel === 'Lückentext';
        const refAnswer = isLuecke
          ? `${q.expectedAnswer || q.vocab.german} (Từ gốc: ${q.vocab.german} — ${q.vocab.vietnamese})`
          : `${q.vocab.german} (${q.vocab.form2} / ${q.vocab.form3}) — ${q.vocab.vietnamese}`;

        if (!userAnswer) {
          map[q.questionNumber] = {
            questionNumber: q.questionNumber,
            status: 'Sai',
            score: 0,
            feedback: 'Bạn đã bỏ trống câu này.',
            recommended_answer: refAnswer,
          };
        } else if (exactAnswer(userAnswer, isLuecke ? q.expectedAnswer :
            q.typeLabel === 'Dịch Đức – Việt' ? q.vocab.vietnamese :
            q.typeLabel === 'Dịch Việt – Đức' ? [q.vocab.german, q.vocab.pos === 'Verben' ? q.vocab.form2 : '', q.vocab.form3]
              .filter(v => v && v !== '-').join(', ') : undefined)) {
          map[q.questionNumber] = {
            questionNumber:q.questionNumber, status:'Đúng', score:1,
            feedback:'Khớp đáp án mẫu.', recommended_answer:refAnswer,
          };
        } else {
          answeredPayload.push({
            questionNumber: q.questionNumber,
            level: q.vocab.level,
            pos: q.vocab.pos,
            type: q.typeLabel,
            prompt: q.prompt,
            referenceAnswer: refAnswer,
            userAnswer,
          });
        }
      }

      for (let i = 0; i < answeredPayload.length; i += CHUNK_SIZE) {
        const chunk = answeredPayload.slice(i, i + CHUNK_SIZE);
        const endIdx = Math.min(i + CHUNK_SIZE, answeredPayload.length);
        setGradingProgress(`Đang chấm ${i + 1}–${endIdx} / ${answeredPayload.length} câu đã làm...`);

        const res = await fetch('/api/grade', {
          method: 'POST',
          headers: await aiHeaders(),
          body: JSON.stringify({ items: chunk }),
        });

        const rawText = await res.text();
        if (!rawText) {
          throw new Error(`Phản hồi rỗng từ máy chủ ở nhóm câu ${i + 1}–${endIdx} (HTTP ${res.status})`);
        }

        const data = JSON.parse(rawText);
        if (!res.ok) {
          throw new Error(data.error || `Lỗi chấm nhóm câu ${i + 1}–${endIdx}`);
        }

        for (const item of data.results || []) {
          map[item.questionNumber] = item;
        }
      }

      setResults(map);

      // Nếu đã đăng nhập, lưu điểm vào Supabase test_results
      if (user) {
        const finalScore = Object.values(map).reduce((sum, r) => sum + Number(r.score || 0), 0);
        const posFilterLabel = mode === 'lueckentext' ? `${pos} (Lückentext)` : pos;
        const { error: saveError } = await supabase.from('test_results').insert({
          user_id: user.id,
          level_filter: level,
          pos_filter: posFilterLabel,
          total_questions: questions.length,
          score: finalScore,
        });
        if (saveError) throw new Error('Đã chấm bài nhưng không lưu được lịch sử.');
        void loadUserProgress(user.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
      setGradingProgress('');
    }
  };

  const handleToggleMastered = async (vocab: VocabItem) => {
    const word = vocab.german;
    const alreadyKnown = masteredWords.includes(word);

    // Cập nhật ngay trên UI
    setMasteredWords((prev) =>
      alreadyKnown ? prev.filter((w) => w !== word) : [...prev, word]
    );

    if (!alreadyKnown) {
      setFlipped(false);
      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
    }

    // Đồng bộ lên Supabase nếu đã đăng nhập
    if (user) {
      const {error} = alreadyKnown
        ? await supabase
          .from('flashcard_progress')
          .delete()
          .eq('user_id', user.id)
          .eq('german_word', word)
        : await supabase.from('flashcard_progress').upsert(
          {
            user_id: user.id,
            german_word: word,
            level: vocab.level,
            status: 'known',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,german_word' }
        );
      if (error && account.current === user.id) {
        setErrorMsg('Không lưu được trạng thái thẻ. Đang tải lại tiến độ.');
        void loadUserProgress(user.id);
      }
    }
  };

  const currentResult = currentQ ? results?.[currentQ.questionNumber] : undefined;
  const totalScore = results
    ? Object.values(results).reduce((sum, r) => sum + Number(r.score || 0), 0)
    : 0;

  const isMastered = currentQ ? masteredWords.includes(currentQ.vocab.german) : false;
  const masteredInDeckCount = questions.filter((q) =>
    masteredWords.includes(q.vocab.german)
  ).length;
  const lvlStyle = currentQ
    ? LEVEL_CARD_STYLE[currentQ.vocab.level] || LEVEL_CARD_STYLE.B1
    : LEVEL_CARD_STYLE.B1;

  const isCurrentLueckentext =
    mode === 'lueckentext' ||
    currentQ?.questionType === 'lueckentext' ||
    currentQ?.typeLabel === 'Lückentext';

  const modes = {
    exam: ['Luyện đề', 'Luyện đề từ vựng', 'Luyện dịch hai chiều Đức – Việt.', 'M5 4h14v17H5z M9 2h6v4H9z M8 11h8 M8 16h6'],
    lueckentext: ['Lückentext', 'Lückentext', 'Điền từ còn thiếu vào câu tiếng Đức.', 'M3 21l5-1L21 7l-4-4L4 16z M14 6l4 4'],
    flashcard: ['Flashcard', 'Flashcard', 'Lật thẻ, nghe phát âm và ôn lại từ vựng.', 'M6 7h15v13H6z M3 16V4h14'],
    communication: ['Giao tiếp', 'Giao tiếp tiếng Đức', 'Luyện phản xạ từ A1 đến C1.', 'M3 4h18v13H9l-6 4z M7 9h10 M7 13h6'],
    lookup: ['Tra cứu', 'Tra cứu từ vựng', 'Tìm nghĩa, dạng từ và ví dụ tiếng Đức.', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6'],
    grammar: ['Ngữ pháp', 'Ngữ pháp', 'Kiểm tra câu và tìm hiểu cách sửa lỗi.', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'],
  };
  const answered = questions.filter(q => answers[q.questionNumber]?.trim()).length;
  const promptParts = !isCurrentLueckentext && currentQ?.prompt.match(/^(.+?): "(.+)"(.*)$/);

  return (
    <div>
      <header className="bg-white">
        <div className="wrap mast">
          <div className="brand">
            <svg width="44" height="40" viewBox="0 0 44 40" aria-hidden="true">
              <path fill="#1653ef" d="M1 3Q12 3 21 10V39Q12 32 1 32Z"/>
              <path fill="#0633c8" d="M23 10Q32 3 43 3V32Q32 32 23 39Z"/>
              <path fill="#ffca29" d="M29 5L37 2V22L33 19L29 24Z"/>
            </svg>Tungg203
          </div>
          <nav aria-label="Chế độ học">
            {(Object.keys(modes) as AppMode[]).map(key => (
              <button key={key} aria-pressed={mode === key} onClick={() => switchMode(key)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                  <path d={modes[key][3]} />
                </svg>
                {modes[key][0]}
              </button>
            ))}
          </nav>
          <AuthBar onUserChange={handleUserChange} study={{
            history: testHistory, known: masteredWords, saved, syncing, syncError, toggle: toggleBookmark,
            speak: speakGerman, status: progressStatus,
          }} />
        </div>
      </header>
      <main className="wrap space-y-6 py-6">
        <section className="hero">
          <h1>{modes[mode][1]}</h1>
          <p>{modes[mode][2]}</p>
        </section>
        {mode === 'communication' && (
          <Communication key={user?.id ?? 'guest'} userId={user?.id} speak={speakGerman} refresh={loadUserProgress} />
        )}
        {showGeneratorBar && (
          <section className="filters">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Trình độ</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l} className="bg-white text-slate-900">
                    {l === 'ALL' ? 'Tất cả (A1–B2)' : l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Loại từ</label>
              <select
                value={pos}
                onChange={(e) => setPos(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
              >
                {POS_LIST.map((p) => (
                  <option key={p} value={p} className="bg-white text-slate-900">
                    {p === 'ALL' ? 'Tất cả 8 nhóm' : p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {mode === 'flashcard' ? 'Số thẻ' : 'Số câu'}
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
              >
                {[5, 10, 15, 20].map((n) => (
                  <option key={n} value={n} className="bg-white text-slate-900">
                    {n} {mode === 'flashcard' ? 'thẻ' : 'câu'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                onClick={handleGenerateExam}
                disabled={loading || submitting}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {loading
                  ? 'Đang tải...'
                  : mode === 'flashcard'
                    ? 'Tạo bộ thẻ'
                    : mode === 'lueckentext'
                      ? 'Tạo bài Lückentext'
                      : 'Tạo đề mới'}
              </button>
            </div>
          </section>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* CHẾ ĐỘ 1 & 2: LÀM BÀI KIỂM TRA / LÜCKENTEXT */}
        {isQuizMode && currentQ && (
          <div className="quiz">
            <section className="question">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>
                  Câu {currentIdx + 1} / {questions.length} · {currentQ.typeLabel}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-800">
                  {isCurrentLueckentext && !results
                    ? currentQ.vocab.level
                    : `${currentQ.vocab.level} · ${currentQ.vocab.pos}`}
                </span>
              </div>

              <div className="prompt">
                {promptParts ? <>
                  {promptParts[1]}
                  <strong>{promptParts[2]}</strong>
                  {promptParts[3]}
                </> : currentQ.prompt}
              </div>

              {isCurrentLueckentext ? (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={answers[currentQ.questionNumber] || ''}
                    disabled={Boolean(results) || submitting}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQ.questionNumber]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && currentIdx < questions.length - 1) {
                        e.preventDefault();
                        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                      }
                    }}
                    placeholder="Điền từ/cụm từ còn thiếu (nhấn Enter để sang câu tiếp theo)..."
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50"
                  />
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={answers[currentQ.questionNumber] || ''}
                  disabled={Boolean(results) || submitting}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [currentQ.questionNumber]: e.target.value }))
                  }
                  placeholder="Nhập câu trả lời của bạn tại đây..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {currentResult && (
                <div
                  className={`space-y-1.5 rounded-lg border p-4 text-sm ${
                    STATUS_STYLE[currentResult.status] || ''
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>Trạng thái: {currentResult.status}</span>
                    <span>+{currentResult.score} điểm</span>
                  </div>
                  <p>
                    <strong>Giải thích:</strong> {currentResult.feedback}
                  </p>
                  <p>
                    <strong>Đáp án nên nhớ:</strong> {currentResult.recommended_answer}
                  </p>
                  {(currentQ.vocab.pos || currentQ.vocab.note) && (
                    <p className="text-xs opacity-90">
                      {currentQ.vocab.pos && (
                        <span>
                          <strong>Loại từ:</strong> {currentQ.vocab.pos}
                        </span>
                      )}
                      {currentQ.vocab.pos && currentQ.vocab.note && <span> • </span>}
                      {currentQ.vocab.note && (
                        <span>
                          <strong>Ghi chú:</strong> {currentQ.vocab.note}
                        </span>
                      )}
                    </p>
                  )}
                  {currentQ.vocab.example && (
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs opacity-85">
                      <span>
                        Ví dụ chuẩn trong bộ từ: <em>{currentQ.vocab.example}</em>
                      </span>
                      <button
                        type="button"
                        onClick={() => speakGerman(currentQ.vocab.example)}
                        className="shrink-0 rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-800 hover:bg-slate-100"
                      >
                        Nghe câu
                      </button>
                    </div>
                  )}
                </div>
              )}
            <div className="flex items-center justify-between">
              <button
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                ← Câu trước
              </button>


              <button
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                disabled={currentIdx === questions.length - 1}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                Câu tiếp theo →
              </button>
            </div>
            </section>
            <aside className="progress">
              <div className="flex justify-between font-bold">
                <h2>Tiến độ</h2><span>{answered}/{questions.length}</span>
              </div>
              <progress aria-label="Số câu đã trả lời" value={answered} max={questions.length} />
              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const resItem = results?.[q.questionNumber];
                  const hasAns = Boolean((answers[q.questionNumber] || '').trim());
                  let btnColor = 'border border-slate-300 bg-white text-slate-800';
                  if (idx === currentIdx) btnColor = 'bg-blue-700 text-white';
                  else if (resItem?.status === 'Đúng') btnColor = 'bg-emerald-200 text-emerald-950';
                  else if (resItem?.status === 'Chấp nhận') btnColor = 'bg-sky-200 text-sky-950';
                  else if (resItem?.status === 'Gần đúng') btnColor = 'bg-amber-200 text-amber-950';
                  else if (resItem?.status === 'Sai') btnColor = 'bg-rose-200 text-rose-950';
                  else if (hasAns) btnColor = 'bg-blue-100 text-blue-900';

                  return (
                    <button
                      key={q.questionNumber}
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-11 rounded-lg text-base font-bold ${btnColor}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {results && (
                <span className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-bold text-white">
                  Tổng điểm: {totalScore} / {questions.length}
                </span>
              )}
              {!results && <div className="flex gap-5 text-sm">
                <span><i className="bg-blue-100"/>Đã trả lời</span>
                <span><i className="bg-blue-700"/>Đang làm</span>
              </div>}
              {!results ? (
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="rounded-lg bg-blue-950 px-6 py-2 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  {submitting ? gradingProgress || 'Đang chấm bài...' : 'Nộp bài'}
                </button>
              ) : (
                <button
                  onClick={handleGenerateExam}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Làm đề mới
                </button>
              )}
            </aside>
          </div>
        )}

        {isQuizMode && !currentQ && !loading && (
          <div className="rounded-xl border border-blue-100 bg-white py-14 px-5 text-center text-sm text-slate-600">
            {mode === 'lueckentext' ? (
              <>
                Chọn trình độ, loại từ và bấm <strong>Tạo bài Lückentext</strong> để luyện điền từ vào chỗ trống.
              </>
            ) : (
              <>
                <h2 className="mb-3 text-xl font-bold text-slate-900">Ôn từ vựng tiếng Đức từ A1 đến B2</h2>
                <p>Chọn trình độ, loại từ và số câu, rồi bấm <strong>Tạo đề mới</strong> để luyện dịch Đức–Việt hoặc Việt–Đức.</p>
                <p className="mt-2">Muốn ôn trước khi làm bài? Mở <strong>Flashcard</strong> để nghe phát âm và xem ví dụ, hoặc chọn <strong>Lückentext</strong> để điền từ còn thiếu trong câu.</p>
              </>
            )}
          </div>
        )}

        {/* Lịch sử làm bài khi đã đăng nhập */}
        {isQuizMode && user && testHistory.length > 0 && (
          <section className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Lịch sử làm bài gần đây
            </h2>
            <div className="divide-y divide-slate-200 text-sm">
              {testHistory.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2">
                  <span className="text-slate-700">
                    Trình độ <strong>{item.level_filter}</strong> · {item.pos_filter}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {item.score} / {item.total_questions} điểm
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CHẾ ĐỘ 3: HỌC FLASHCARD */}
        {mode === 'flashcard' && (
          <div className="space-y-5">
            {currentQ ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Thẻ {currentIdx + 1} / {questions.length}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 ${lvlStyle.badge}`}>
                      {currentQ.vocab.level} · {currentQ.vocab.pos}
                    </span>
                    {isMastered && (
                      <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-white">
                        Đã thuộc
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">
                      Bộ thẻ này: {masteredInDeckCount} / {questions.length}
                      {user ? ` (Tổng tài khoản: ${masteredWords.length})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakGerman(currentQ.vocab.german)}
                      className="rounded-full border border-slate-300 bg-white px-3 py-1 text-slate-800 hover:bg-slate-50"
                    >
                      Nghe phát âm (DE)
                    </button>
                  </div>
                </div>

                {/* Mặt thẻ 2 chiều */}
                <div
                  onClick={() => setFlipped((f) => !f)}
                  className={`min-h-[250px] cursor-pointer rounded-2xl border-2 p-6 shadow-sm transition hover:shadow-md ${
                    isMastered
                      ? 'border-emerald-500 bg-emerald-50'
                      : flipped
                        ? lvlStyle.backBorder
                        : lvlStyle.frontBorder
                  }`}
                >
                  {!flipped ? (
                    <div className="flex min-h-[200px] flex-col items-center justify-center space-y-2 text-center">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Mặt trước · Tiếng Đức (bấm hoặc nhấn Space để lật)
                      </span>
                      <p className="text-3xl font-bold text-slate-900">{currentQ.vocab.german}</p>
                      <p className="text-sm text-slate-600">
                        {currentQ.vocab.form2} · {currentQ.vocab.form3}
                      </p>
                    </div>
                  ) : (
                    <div className="flex min-h-[200px] flex-col justify-between space-y-4">
                      <div className="space-y-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Mặt sau · Nghĩa &amp; Ví dụ
                        </span>
                        <p className="text-2xl font-bold text-slate-900">
                          {currentQ.vocab.vietnamese}
                        </p>
                        <p className="text-sm font-medium text-slate-700">
                          {currentQ.vocab.german} ({currentQ.vocab.form2} / {currentQ.vocab.form3})
                        </p>
                      </div>

                      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-800">
                        <div className="flex items-start justify-between gap-2">
                          <p>
                            <strong>Ví dụ:</strong> <em>{currentQ.vocab.example}</em>
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakGerman(currentQ.vocab.example);
                            }}
                            className="shrink-0 rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                          >
                            Đọc ví dụ
                          </button>
                        </div>
                        {currentQ.vocab.note && (
                          <p>
                            <strong>Ghi chú:</strong> {currentQ.vocab.note}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Thanh điều hướng Flashcard */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFlipped(false);
                      setCurrentIdx((i) => Math.max(0, i - 1));
                    }}
                    disabled={currentIdx === 0}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    ← Thẻ trước
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="rounded-lg border border-slate-900 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                    >
                      {flipped ? 'Xem mặt trước' : 'Lật thẻ'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleMastered(currentQ.vocab)}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                        isMastered
                          ? 'bg-slate-600 hover:bg-slate-700'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      {isMastered ? 'Bỏ đánh dấu đã thuộc' : 'Đã thuộc'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFlipped(false);
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                    }}
                    disabled={currentIdx === questions.length - 1}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Thẻ tiếp theo →
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-blue-100 bg-white py-14 px-5 text-center text-sm text-slate-600">
                Chọn trình độ, loại từ và bấm <strong>Tạo bộ thẻ</strong> để bắt đầu học Flashcard.
              </div>
            )}
          </div>
        )}

        {/* CHẾ ĐỘ 4: TRA CỨU TỪ QUA GEMINI & TỰ LƯU DB */}
        {mode === 'lookup' && (
          <section className="space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
            <form onSubmit={handleLookupWord} className="flex gap-2">
              <input
                type="text"
                value={lookupQuery}
                readOnly={lookupLoading}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Nhập từ tiếng Đức cần tra (vd: sich einigen, die Rückmeldung, vermeiden)..."
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {lookupLoading ? 'Đang tra...' : 'Tra cứu'}
              </button>
            </form>

            {wordPreview && <p role="status" className="rounded-xl bg-blue-50 p-4">{wordPreview}</p>}
            {lookupItem && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold text-slate-900">
                      {lookupItem.german}
                    </span>
                    <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                      {lookupItem.level} · {lookupItem.pos}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        lookupDbStatus === 'inserted'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {lookupDbStatus === 'inserted'
                        ? 'Đã thêm mới vào DB'
                        : 'Đã có trong DB'}
                    </span>
                    {user && <button className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800"
                      disabled={syncing} onClick={() => toggleBookmark(lookupItem)}>
                      {saved.some(w => w.german === lookupItem.german) ? 'Bỏ lưu' : 'Lưu vào sổ từ'}
                    </button>}
                    {user && syncError && <p role="alert">{syncError}</p>}
                    <button
                      type="button"
                      onClick={() => speakGerman(lookupItem.german)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      Nghe từ
                    </button>
                  </div>
                </div>

                <p>
                  <strong>Nghĩa:</strong> {lookupItem.vietnamese}
                </p>
                <p>
                  <strong>Dạng 2 / Dạng 3:</strong> {lookupItem.form2} | {lookupItem.form3}
                </p>

                {lookupItem.example && (
                  <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                    <p>
                      <strong>Ví dụ:</strong> <em>{lookupItem.example}</em>
                    </p>
                    <button
                      type="button"
                      onClick={() => speakGerman(lookupItem.example)}
                      className="shrink-0 rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      Nghe câu
                    </button>
                  </div>
                )}

                {lookupItem.note && (
                  <p className="text-xs text-slate-600">
                    <strong>Ghi chú:</strong> {lookupItem.note}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* CHẾ ĐỘ 5: KIỂM TRA NGỮ PHÁP QUA GEMINI */}
        {mode === 'grammar' && (
          <section className="space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
            <form onSubmit={handleCheckGrammar} className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-base font-semibold text-slate-800">
                  Nhập câu hoặc đoạn văn tiếng Đức cần kiểm tra
                </label>
                <span className="text-xs text-slate-500">{grammarInput.length} / 2000</span>
              </div>

              <textarea
                rows={4}
                value={grammarInput}
                readOnly={grammarLoading}
                onChange={(e) => setGrammarInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleCheckGrammar();
                  }
                }}
                placeholder="Ví dụ: Ich habe gestern nach Berlin gefahren, weil ich meine Freunde besuchen wollte..."
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Mẹo: Nhấn <strong>Ctrl + Enter</strong> để kiểm tra nhanh
                </span>
                <div className="flex items-center gap-2">
                  {grammarInput && !grammarLoading && (
                    <button
                      type="button"
                      onClick={() => {
                        setGrammarInput('');
                        setGrammarResult(null);
                        setErrorMsg('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Xóa
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={grammarLoading || !grammarInput.trim()}
                    className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {grammarLoading ? 'Đang kiểm tra...' : 'Kiểm tra ngữ pháp'}
                  </button>
                </div>
              </div>
            </form>

            {grammarPreview && <p role="status" lang="de" className="whitespace-pre-wrap rounded-xl bg-blue-50 p-4">{grammarPreview}</p>}
            {grammarResult && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
                {/* Trạng thái tổng quan */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      grammarResult.is_correct
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    {grammarResult.overall_assessment}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakGerman(grammarResult.corrected_text)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      Nghe câu chuẩn
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText(grammarResult.corrected_text)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      {copiedCorrected ? 'Đã chép' : 'Sao chép câu sửa'}
                    </button>
                  </div>
                </div>

                {/* Câu đã sửa chuẩn */}
                <div className="space-y-1 rounded-lg border border-emerald-200 bg-white p-3.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Câu / Đoạn văn đã sửa chuẩn
                  </span>
                  <p className="whitespace-pre-line text-base font-semibold text-slate-900">
                    {grammarResult.corrected_text}
                  </p>
                </div>

                {/* Gợi ý diễn đạt tự nhiên hơn (nếu khác câu sửa) */}
                {grammarResult.natural_alternative &&
                  grammarResult.natural_alternative !== grammarResult.corrected_text && (
                    <div className="space-y-1 rounded-lg border border-sky-200 bg-sky-50/70 p-3.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-sky-900">
                        Gợi ý diễn đạt tự nhiên hơn (bản xứ)
                      </span>
                      <p className="whitespace-pre-line text-sm font-medium text-slate-900">
                        {grammarResult.natural_alternative}
                      </p>
                    </div>
                  )}

                {/* Chi tiết từng lỗi */}
                {grammarResult.errors.length > 0 ? (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Chi tiết các lỗi cần sửa ({grammarResult.errors.length})
                    </h3>
                    <div className="space-y-2">
                      {grammarResult.errors.map((errItem, idx) => (
                        <div
                          key={idx}
                          className="space-y-1 rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="rounded bg-rose-100 px-2 py-0.5 font-medium text-rose-900 line-through">
                              {errItem.original}
                            </span>
                            <span className="text-slate-400">→</span>
                            <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-950">
                              {errItem.correction}
                            </span>
                            {errItem.rule && (
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                {errItem.rule}
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-slate-700">
                            {errItem.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                    Không phát hiện lỗi ngữ pháp hay chính tả nào trong đoạn văn của bạn.
                  </p>
                )}

                {/* Nhận xét tổng quan */}
                {grammarResult.summary_note && (
                  <p className="text-xs text-slate-600">
                    <strong>Nhận xét &amp; mẹo ghi nhớ:</strong> {grammarResult.summary_note}
                  </p>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
