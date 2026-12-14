'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import AuthBar from '@/components/AuthBar';
import { supabase } from '@/lib/supabase';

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

type TestHistoryItem = {
  id: string;
  level_filter: string;
  pos_filter: string;
  total_questions: number;
  score: number;
  created_at: string;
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

type AppMode = 'exam' | 'lueckentext' | 'flashcard' | 'lookup' | 'grammar';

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

const CHUNK_SIZE = 3;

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

  // Tải tiến độ Flashcard và lịch sử bài test khi người dùng đăng nhập
  const loadUserProgress = useCallback(async (userId: string) => {
    const [{ data: fcData }, { data: histData }] = await Promise.all([
      supabase
        .from('flashcard_progress')
        .select('german_word')
        .eq('user_id', userId)
        .eq('status', 'known'),
      supabase
        .from('test_results')
        .select('id, level_filter, pos_filter, total_questions, score, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    if (fcData) {
      setMasteredWords(fcData.map((row) => row.german_word));
    }
    if (histData) {
      setTestHistory(histData);
    }
  }, []);

  const handleUserChange = useCallback(
    (nextUser: User | null) => {
      setUser(nextUser);
      if (nextUser) {
        loadUserProgress(nextUser.id);
      } else {
        setMasteredWords([]);
        setTestHistory([]);
      }
    },
    [loadUserProgress]
  );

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
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Phím tắt bàn phím khi ở chế độ Flashcard (Space: lật thẻ, Trái/Phải: chuyển thẻ)
  useEffect(() => {
    if (mode !== 'flashcard' || questions.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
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
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLookupWord = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = lookupQuery.trim();
    if (!q || lookupLoading) return;

    setLookupLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/vocab-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });

      const rawText = await res.text();
      if (!rawText) throw new Error('Máy chủ trả về dữ liệu tra cứu rỗng.');
      const data = JSON.parse(rawText);

      if (!res.ok) throw new Error(data.error || 'Lỗi tra cứu từ');
      setLookupItem(data.vocab);
      setLookupDbStatus(data.dbStatus);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCheckGrammar = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = grammarInput.trim();
    if (!text || grammarLoading) return;

    setGrammarLoading(true);
    setErrorMsg('');
    setCopiedCorrected(false);

    try {
      const res = await fetch('/api/grammar-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      const rawText = await res.text();
      if (!rawText) throw new Error('Máy chủ trả về dữ liệu kiểm tra ngữ pháp rỗng.');
      const data = JSON.parse(rawText);

      if (!res.ok) throw new Error(data.error || 'Lỗi kiểm tra ngữ pháp');
      setGrammarResult(data);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setGrammarLoading(false);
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
          headers: { 'Content-Type': 'application/json' },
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

        if (i + CHUNK_SIZE < answeredPayload.length) {
          await new Promise((r) => setTimeout(r, 700));
        }
      }

      setResults(map);

      // Nếu đã đăng nhập, lưu điểm vào Supabase test_results
      if (user) {
        const finalScore = Object.values(map).reduce((sum, r) => sum + Number(r.score || 0), 0);
        const posFilterLabel = mode === 'lueckentext' ? `${pos} (Lückentext)` : pos;
        await supabase.from('test_results').insert({
          user_id: user.id,
          level_filter: level,
          pos_filter: posFilterLabel,
          total_questions: questions.length,
          score: finalScore,
        });
        loadUserProgress(user.id);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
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
      if (alreadyKnown) {
        await supabase
          .from('flashcard_progress')
          .delete()
          .eq('user_id', user.id)
          .eq('german_word', word);
      } else {
        await supabase.from('flashcard_progress').upsert(
          {
            user_id: user.id,
            german_word: word,
            level: vocab.level,
            status: 'known',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,german_word' }
        );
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

  return (
    <div style={{ colorScheme: 'light' }} className="min-h-screen bg-slate-100 text-slate-900">
      <main className="mx-auto max-w-3xl space-y-6 p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-900">Tungg203 — Vokabelntest</h1>
            <p className="text-sm text-slate-600">
              Học Flashcard, Lückentext, Tra cứu, Ngữ pháp &amp; luyện đề ngẫu nhiên (A1–B2)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Chuyển chế độ Làm bài / Lückentext / Flashcard / Tra cứu / Ngữ pháp */}
            <div className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-white p-1 text-sm font-semibold">
              <button
                type="button"
                onClick={() => switchMode('exam')}
                className={`rounded-md px-3 py-1.5 transition ${
                  mode === 'exam'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Làm bài test
              </button>
              <button
                type="button"
                onClick={() => switchMode('lueckentext')}
                className={`rounded-md px-3 py-1.5 transition ${
                  mode === 'lueckentext'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Lückentext
              </button>
              <button
                type="button"
                onClick={() => switchMode('flashcard')}
                className={`rounded-md px-3 py-1.5 transition ${
                  mode === 'flashcard'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Flashcard
              </button>
              <button
                type="button"
                onClick={() => switchMode('lookup')}
                className={`rounded-md px-3 py-1.5 transition ${
                  mode === 'lookup'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Tra cứu
              </button>
              <button
                type="button"
                onClick={() => switchMode('grammar')}
                className={`rounded-md px-3 py-1.5 transition ${
                  mode === 'grammar'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Ngữ pháp
              </button>
            </div>

            {/* Thanh tài khoản Supabase */}
            <AuthBar onUserChange={handleUserChange} />
          </div>
        </header>

        {/* Bộ lọc tạo đề / bộ thẻ */}
        {showGeneratorBar && (
          <section className="grid grid-cols-1 gap-3 rounded-xl border border-slate-300 bg-white p-4 shadow-xs sm:grid-cols-4">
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
                    ? 'Lấy bộ thẻ random'
                    : mode === 'lueckentext'
                      ? 'Tạo bài Lückentext'
                      : 'Ra đề random'}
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
          <div className="space-y-5">
            {/* Thanh chọn nhanh từng câu */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {questions.map((q, idx) => {
                  const resItem = results?.[q.questionNumber];
                  const hasAns = Boolean((answers[q.questionNumber] || '').trim());
                  let btnColor = 'border border-slate-300 bg-white text-slate-800';
                  if (idx === currentIdx) btnColor = 'bg-slate-900 text-white';
                  else if (resItem?.status === 'Đúng') btnColor = 'bg-emerald-200 text-emerald-950';
                  else if (resItem?.status === 'Chấp nhận') btnColor = 'bg-sky-200 text-sky-950';
                  else if (resItem?.status === 'Gần đúng') btnColor = 'bg-amber-200 text-amber-950';
                  else if (resItem?.status === 'Sai') btnColor = 'bg-rose-200 text-rose-950';
                  else if (hasAns) btnColor = 'bg-blue-100 text-blue-900';

                  return (
                    <button
                      key={q.questionNumber}
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-8 w-8 rounded-md text-xs font-bold ${btnColor}`}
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
            </div>

            {/* Thẻ câu hỏi hiện tại */}
            <section className="space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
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

              <p className="whitespace-pre-line text-lg font-semibold leading-relaxed text-slate-900">
                {currentQ.prompt}
              </p>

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
            </section>

            {/* Thanh điều hướng Câu trước / Nộp bài / Câu tiếp theo */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                ← Câu trước
              </button>

              {!results ? (
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="rounded-lg bg-emerald-700 px-6 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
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

              <button
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                disabled={currentIdx === questions.length - 1}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                Câu tiếp theo →
              </button>
            </div>
          </div>
        )}

        {isQuizMode && !currentQ && !loading && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            {mode === 'lueckentext' ? (
              <>
                Chọn trình độ, loại từ và bấm <strong>Tạo bài Lückentext</strong> để luyện điền từ vào chỗ trống.
              </>
            ) : (
              <>
                Chọn trình độ, loại từ và bấm <strong>Ra đề random</strong> để bắt đầu làm bài kiểm tra.
              </>
            )}
          </div>
        )}

        {/* Lịch sử làm bài khi đã đăng nhập */}
        {isQuizMode && user && testHistory.length > 0 && (
          <section className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Lịch sử làm bài gần đây ({user.email})
            </h2>
            <div className="divide-y divide-slate-200 text-sm">
              {testHistory.map((item) => (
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
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                Chọn trình độ, loại từ và bấm <strong>Lấy bộ thẻ random</strong> để bắt đầu học Flashcard.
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
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Nhập từ tiếng Đức cần tra (vd: sich einigen, die Rückmeldung, vermeiden)..."
                className="flex-1 rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {lookupLoading ? 'Đang tra...' : 'Tra cứu'}
              </button>
            </form>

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

                  <div className="flex items-center gap-2">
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
                  {grammarInput && (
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