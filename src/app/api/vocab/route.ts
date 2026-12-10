import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

type RawVocabItem = {
  id: string | number;
  level?: string | null;
  pos?: string | null;
  german?: string | null;
  form2?: string | null;
  form3?: string | null;
  vietnamese?: string | null;
  example?: string | null;
  note?: string | null;
};

type VocabItem = {
  id: string | number;
  level: string;
  pos: string;
  german: string;
  form2: string;
  form3: string;
  vietnamese: string;
  example: string;
  note: string;
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\s*\|\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

function pickFrom<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function buildLueckentextQuestion(item: VocabItem, seed: number) {
  const cleanGerman = item.german.trim();
  const posLower = item.pos.toLowerCase();

  const strippedWord = cleanGerman
    .replace(/^(der|die|das|ein|eine|einen|einem|einer)\s+/i, '')
    .replace(/^sich\s+/i, '')
    .trim();

  const rawSentences = splitSentences(item.example);
  const orderedSentences =
    rawSentences.length > 0
      ? rawSentences.map((_, i) => rawSentences[(i + seed) % rawSentences.length])
      : [];

  const baseCandidates = Array.from(
    new Set([cleanGerman, strippedWord, item.form2, item.form3].filter((v) => v && v !== '-'))
  ).sort((a, b) => b.length - a.length);

  const candidates =
    baseCandidates.length > 1 && seed % 2 === 1
      ? [...baseCandidates.slice(1), baseCandidates[0]]
      : baseCandidates;

  for (const sentence of orderedSentences) {
    for (const candidate of candidates) {
      const regex = new RegExp(
        `(?<![A-Za-zÄÖÜäöüß])${escapeRegExp(candidate)}(?![A-Za-zÄÖÜäöüß])`,
        'i'
      );
      const match = sentence.match(regex);

      if (match) {
        const maskedSentence = sentence.replace(regex, '______');
        const metaHints = [
          item.pos ? `Loại từ: ${item.pos}` : '',
          item.note ? `Ghi chú: ${item.note}` : '',
        ]
          .filter(Boolean)
          .join(' • ');

        return {
          matchedExample: true,
          questionType: 'lueckentext' as const,
          typeLabel: 'Lückentext',
          expectedAnswer: match[0],
          maskedSentence,
          prompt:
            `Điền từ/cụm từ thích hợp vào chỗ trống (______):\n` +
            `"${maskedSentence}"\n` +
            `Nghĩa: ${item.vietnamese}` +
            (metaHints ? `\n(${metaHints})` : ''),
        };
      }
    }
  }

  const nounTemplates = [
    `Heute brauche ich ______ (${item.vietnamese}) für den Alltag.`,
    `Im Kurs besprechen wir das Thema ______ (${item.vietnamese}).`,
    `Hast du ______ (${item.vietnamese}) schon gesehen?`,
  ];

  const verbTemplates = [
    `Ich möchte heute ______ (${item.vietnamese}) üben.`,
    `Wir müssen das Thema ______ (${item.vietnamese}) genau erklären.`,
    `Kannst du mir dabei helfen, das richtig zu ______ (${item.vietnamese})?`,
  ];

  const adjOrAdvTemplates = [
    `Die Situation ist heute ziemlich ______ (${item.vietnamese}).`,
    `Das Ergebnis klingt für mich sehr ______ (${item.vietnamese}).`,
    `In diesem Kontext passt das Wort ______ (${item.vietnamese}) gut.`,
  ];

  const generalTemplates = [
    `In diesem Satz fehlt das Wort ______ (${item.vietnamese}).`,
    `Ergänze passend zum Kontext: ______ (${item.vietnamese}).`,
    `Welche Form passt hier? „______“ (${item.vietnamese}).`,
  ];

  let templates = generalTemplates;
  if (
    posLower.includes('nomen') ||
    posLower.includes('substantiv') ||
    posLower.includes('danh từ')
  ) {
    templates = nounTemplates;
  } else if (posLower.includes('verb') || posLower.includes('động từ')) {
    templates = verbTemplates;
  } else if (
    posLower.includes('adj') ||
    posLower.includes('adv') ||
    posLower.includes('tính từ') ||
    posLower.includes('trạng từ')
  ) {
    templates = adjOrAdvTemplates;
  }

  const chosenTemplate = pickFrom(templates, seed);
  const answerTarget = strippedWord || cleanGerman;

  return {
    matchedExample: false,
    questionType: 'lueckentext' as const,
    typeLabel: 'Lückentext',
    expectedAnswer: answerTarget,
    maskedSentence: chosenTemplate,
    prompt:
      `Điền từ tiếng Đức vào chỗ trống (______):\n` +
      `"${chosenTemplate}"` +
      (item.note ? `\nGợi ý: ${item.note}` : ''),
  };
}

function buildStandardQuestion(item: VocabItem, idx: number) {
  const subMode = idx % 3;
  let typeLabel = 'Dịch Đức – Việt';
  let prompt = `Dịch sang tiếng Việt (nêu rõ sắc thái/loại từ nếu cần): "${item.german}"`;

  if (subMode === 1) {
    typeLabel = 'Dịch Việt – Đức';
    prompt = `Dịch sang tiếng Đức (kèm Artikel + Plural nếu là danh từ, hoặc 3 dạng nếu là động từ): "${item.vietnamese}"`;
  } else if (subMode === 2) {
    typeLabel = 'Đặt câu ứng dụng';
    prompt = `Đặt một câu tiếng Đức hoàn chỉnh với: "${item.german}" (${item.vietnamese})`;
  }

  return {
    questionType: 'standard' as const,
    typeLabel,
    expectedAnswer: subMode === 0 ? item.vietnamese : item.german,
    prompt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const level = (searchParams.get('level') || 'ALL').trim().toUpperCase();
    const pos = (searchParams.get('pos') || 'ALL').trim().toUpperCase();
    const mode = (searchParams.get('mode') || 'standard').trim().toLowerCase();
    const rawCount = Number(searchParams.get('count') || 15);
    const count = Number.isFinite(rawCount) ? Math.min(Math.max(rawCount, 5), 50) : 15;

    const supabaseUrl = (
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ppsvpaurnsxoathmlzzc.supabase.co'
    )
      .trim()
      .replace(/\/rest\/v1\/?$/, '')
      .replace(/\/+$/, '');

    const supabaseAnonKey = (
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      'sb_publishable_LHnlqVzwQnsaRs80HFk4gg_KdZtSiQA'
    ).trim();

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        {
          error:
            'Thiếu cấu hình biến môi trường NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY',
        },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    let query = supabase
      .from('vocab_items')
      .select('id, level, pos, german, form2, form3, vietnamese, example, note');

    if (level !== 'ALL') {
      query = query.ilike('level', level);
    }
    if (pos !== 'ALL') {
      query = query.ilike('pos', pos);
    }

    const { data: rawItems, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: `Lỗi truy vấn Supabase: ${error.message}` },
        { status: 502 }
      );
    }

    const filtered: VocabItem[] = ((rawItems as RawVocabItem[] | null) || [])
      .map((item) => ({
        id: item.id,
        level: typeof item?.level === 'string' ? item.level.trim().toUpperCase() : '',
        pos: typeof item?.pos === 'string' ? item.pos.trim() : '',
        german: typeof item?.german === 'string' ? item.german.trim() : '',
        form2: typeof item?.form2 === 'string' ? item.form2.trim() : '',
        form3: typeof item?.form3 === 'string' ? item.form3.trim() : '',
        vietnamese: typeof item?.vietnamese === 'string' ? item.vietnamese.trim() : '',
        example: typeof item?.example === 'string' ? item.example.trim() : '',
        note: typeof item?.note === 'string' ? item.note.trim() : '',
      }))
      .filter((item) => {
        const okLevel = level === 'ALL' || item.level === level;
        const okPos = pos === 'ALL' || item.pos.toUpperCase() === pos;
        return okLevel && okPos && Boolean(item.german) && Boolean(item.vietnamese);
      });

    const pool = [...filtered];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const runSeed = Math.floor(Math.random() * 1000);

    // Khi chọn chế độ riêng Lückentext, ưu tiên các từ khớp được câu ví dụ lên đầu
    const orderedPool =
      mode === 'lueckentext'
        ? [
            ...pool.filter(
              (item, idx) => buildLueckentextQuestion(item, idx + runSeed).matchedExample
            ),
            ...pool.filter(
              (item, idx) => !buildLueckentextQuestion(item, idx + runSeed).matchedExample
            ),
          ]
        : pool;

    const questions = orderedPool.slice(0, count).map((item, idx) => {
      const useLueckentext =
        mode === 'lueckentext' || (mode === 'all' && idx % 4 === 3);

      if (useLueckentext) {
        const luecke = buildLueckentextQuestion(item, idx + runSeed);
        return {
          questionNumber: idx + 1,
          questionType: luecke.questionType,
          typeLabel: luecke.typeLabel,
          vocab: item,
          expectedAnswer: luecke.expectedAnswer,
          maskedSentence: luecke.maskedSentence,
          prompt: luecke.prompt,
        };
      }

      const std = buildStandardQuestion(item, idx);
      return {
        questionNumber: idx + 1,
        questionType: std.questionType,
        typeLabel: std.typeLabel,
        vocab: item,
        expectedAnswer: std.expectedAnswer,
        prompt: std.prompt,
      };
    });

    return NextResponse.json({
      mode,
      questions,
      vocabList: pool,
      totalPool: filtered.length,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Lỗi máy chủ khi tải từ vựng từ Supabase';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}