'use client';

import { useEffect, useState } from 'react';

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
  typeLabel: string;
  prompt: string;
  vocab: VocabItem;
};

type GradeResult = {
  questionNumber: number;
  status: 'Đúng' | 'Chấp nhận' | 'Gần đúng' | 'Sai';
  score: number;
  feedback: string;
  recommended_answer: string;
};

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
    frontBorder: 'border-emerald-300 bg-gradient-to-br from-white to-emerald-50/60',
    backBorder: 'border-emerald-400 bg-emerald-50/40',
  },
  A2: {
    badge: 'bg-sky-100 text-sky-900 border-sky-300',
    frontBorder: 'border-sky-300 bg-gradient-to-br from-white to-sky-50/60',
    backBorder: 'border-sky-400 bg-sky-50/40',
  },
  B1: {
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    frontBorder: 'border-amber-300 bg-gradient-to-br from-white to-amber-50/60',
    backBorder: 'border-amber-400 bg-amber-50/40',
  },
  'B1+': {
    badge: 'bg-orange-100 text-orange-900 border-orange-300',
    frontBorder: 'border-orange-300 bg-gradient-to-br from-white to-orange-50/60',
    backBorder: 'border-orange-400 bg-orange-50/40',
  },
  B2: {
    badge: 'bg-violet-100 text-violet-900 border-violet-300',
    frontBorder: 'border-violet-300 bg-gradient-to-br from-white to-violet-50/60',
    backBorder: 'border-violet-400 bg-violet-50/40',
  },
};

const CHUNK_SIZE = 3;

export default function VokabelntestPage() {
  const [mode, setMode] = useState<'exam' | 'flashcard'>('exam');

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

  // State cho chế độ Flashcard
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<number[]>([]);

  const currentQ = questions[currentIdx];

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
    setMasteredIds([]);

    try {
      const params = new URLSearchParams({ level, pos, count: String(count) });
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

      // Tách câu bỏ trống (chấm Sai 0đ ngay) và câu có nhập đáp án (gửi Gemini)
      for (const q of questions) {
        const userAnswer = (answers[q.questionNumber] || '').trim();
        const refAnswer = `${q.vocab.german} (${q.vocab.form2} / ${q.vocab.form3}) — ${q.vocab.vietnamese}`;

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

      // Chia nhỏ từng lô 3 câu để chấm ổn định cho đề 20 câu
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
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
      setGradingProgress('');
    }
  };

  const currentResult = currentQ ? results?.[currentQ.questionNumber] : undefined;
  const totalScore = results
    ? Object.values(results).reduce((sum, r) => sum + Number(r.score || 0), 0)
    : 0;

  const isMastered = currentQ ? masteredIds.includes(currentQ.vocab.id) : false;
  const lvlStyle = currentQ
    ? LEVEL_CARD_STYLE[currentQ.vocab.level] || LEVEL_CARD_STYLE.B1
    : LEVEL_CARD_STYLE.B1;

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">Tungg203 — Vokabelntest</h1>
          <p className="text-sm text-slate-600">
            Học Flashcard &amp; luyện đề ngẫu nhiên từ Google Sheet 500 từ (A1–B2)
          </p>
        </div>

        {/* Chuyển chế độ Làm bài / Flashcard */}
        <div className="inline-flex rounded-lg border bg-slate-100 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setMode('exam')}
            className={`rounded-md px-3.5 py-1.5 transition ${
              mode === 'exam' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Làm bài test
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('flashcard');
              setFlipped(false);
            }}
            className={`rounded-md px-3.5 py-1.5 transition ${
              mode === 'flashcard' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Flashcard
          </button>
        </div>
      </header>

      {/* Bộ lọc tạo đề / bộ thẻ */}
      <section className="grid grid-cols-1 gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Trình độ</label>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="w-full rounded-lg border bg-white p-2 text-sm"
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>{l === 'ALL' ? 'Tất cả (A1–B2)' : l}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Loại từ</label>
          <select
            value={pos}
            onChange={(e) => setPos(e.target.value)}
            className="w-full rounded-lg border bg-white p-2 text-sm"
          >
            {POS_LIST.map((p) => (
              <option key={p} value={p}>{p === 'ALL' ? 'Tất cả 8 nhóm' : p}</option>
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
            className="w-full rounded-lg border bg-white p-2 text-sm"
          >
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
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
                : 'Ra đề random'}
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* CHẾ ĐỘ 1: LÀM BÀI KIỂM TRA */}
      {mode === 'exam' && currentQ && (
        <div className="space-y-5">
          {/* Thanh chọn nhanh từng câu */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {questions.map((q, idx) => {
                const resItem = results?.[q.questionNumber];
                const hasAns = Boolean((answers[q.questionNumber] || '').trim());
                let btnColor = 'bg-slate-100 text-slate-700';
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
          <section className="space-y-4 rounded-xl border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>
                Câu {currentIdx + 1} / {questions.length} · {currentQ.typeLabel}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                {currentQ.vocab.level} · {currentQ.vocab.pos}
              </span>
            </div>

            <p className="text-lg font-semibold text-slate-900">{currentQ.prompt}</p>

            <textarea
              rows={3}
              value={answers[currentQ.questionNumber] || ''}
              disabled={Boolean(results) || submitting}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [currentQ.questionNumber]: e.target.value }))
              }
              placeholder="Nhập câu trả lời của bạn tại đây..."
              className="w-full rounded-lg border p-3 text-sm focus:border-slate-900 focus:outline-none disabled:bg-slate-50"
            />

            {/* Chỉ hiển thị kết quả sau khi bấm Nộp bài */}
            {currentResult && (
              <div className={`space-y-1.5 rounded-lg border p-4 text-sm ${STATUS_STYLE[currentResult.status] || ''}`}>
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
                <p className="pt-1 text-xs opacity-80">
                  Ví dụ chuẩn trong bộ từ: <em>{currentQ.vocab.example}</em>
                </p>
              </div>
            )}
          </section>

          {/* Thanh điều hướng Câu trước / Nộp bài / Câu tiếp theo */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              ← Câu trước
            </button>

            {!results ? (
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-lg bg-emerald-700 px-6 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {submitting ? (gradingProgress || 'Đang chấm bài...') : 'Nộp bài'}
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
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Câu tiếp theo →
            </button>
          </div>
        </div>
      )}

      {/* CHẾ ĐỘ 2: HỌC FLASHCARD */}
      {mode === 'flashcard' && (
        <div className="space-y-5">
          {currentQ ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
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

                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">
                    Đã thuộc: {masteredIds.length} / {questions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakGerman(currentQ.vocab.german)}
                    className="rounded-full border bg-white px-3 py-1 text-slate-700 hover:bg-slate-50"
                  >
                    Nghe phát âm (DE)
                  </button>
                </div>
              </div>

              {/* Mặt thẻ 2 chiều có màu theo level & trạng thái */}
              <div
                onClick={() => setFlipped((f) => !f)}
                className={`min-h-[250px] cursor-pointer rounded-2xl border-2 p-6 shadow-sm transition hover:shadow-md ${
                  isMastered
                    ? 'border-emerald-500 bg-emerald-50/70'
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
                      <p className="text-2xl font-bold text-slate-900">{currentQ.vocab.vietnamese}</p>
                      <p className="text-sm font-medium text-slate-700">
                        {currentQ.vocab.german} ({currentQ.vocab.form2} / {currentQ.vocab.form3})
                      </p>
                    </div>

                    <div className="space-y-1.5 rounded-xl border bg-white/80 p-3.5 text-sm text-slate-700">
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
                          className="shrink-0 rounded border bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
                  className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  ← Thẻ trước
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="rounded-lg border border-slate-900 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                  >
                    {flipped ? 'Xem mặt trước' : 'Lật thẻ'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const id = currentQ.vocab.id;
                      setMasteredIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                      setFlipped(false);
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                    }}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                  >
                    Đã thuộc
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                  }}
                  disabled={currentIdx === questions.length - 1}
                  className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  Thẻ tiếp theo →
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
              Chọn trình độ, loại từ và bấm <strong>Lấy bộ thẻ random</strong> để bắt đầu học Flashcard.
            </div>
          )}
        </div>
      )}
    </main>
  );
}