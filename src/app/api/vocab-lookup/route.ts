import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

async function generateWithRetry(
  client: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxRetries = 2
) {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await client.models.generateContent(params);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      const status = err?.status || err?.code;
      const isTemporaryOverload =
        status === 503 ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand');

      if (!isTemporaryOverload || attempt === maxRetries) {
        throw err;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }

  throw lastError;
}

function normalizeGerman(str = ''): string {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeLevel(str = ''): string {
  return str.trim().toUpperCase();
}

function takeSingleSentence(text = ''): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const match = cleaned.match(/^.+?[.!?](?=\s|$)/);
  return match ? match[0].trim() : cleaned;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = typeof body?.query === 'string' ? body.query.trim() : '';

    if (!query) {
      return NextResponse.json({ error: 'Vui lòng nhập từ cần tra cứu.' }, { status: 400 });
    }

    const prompt = `
Bạn là trợ lý từ điển tiếng Đức - Việt cho người học.
Hãy tra cứu từ/cụm từ tiếng Đức: "${query}"

Trả về CHỈ một object JSON hợp lệ (không markdown, không giải thích thêm) với đúng các khóa sau:
{
  "level": "A1 | A2 | B1 | B1+ | B2",
  "pos": "Nomen | Verben | Adjektive | Adverbien | Präpositionen | Konjunktionen | Komposita | Feste Verbindungen",
  "german": "từ tiếng Đức chuẩn (với Nomen kèm mạo từ der/die/das; với Verben phản thân ghi sich ...)",
  "form2": "với Nomen: Genitiv (vd: des Tisches / der Tür); với Verben: Präteritum; khác: '-'",
  "form3": "với Nomen: Plural (vd: die Tische / '-'); với Verben: Perfekt (vd: hat gekauft / ist gefahren); khác: '-'",
  "vietnamese": "nghĩa tiếng Việt ngắn gọn, rõ ràng",
  "example": "CHỈ MỘT câu ví dụ tiếng Đức tự nhiên, đúng trình độ",
  "note": "ghi chú ngữ pháp, cách dùng hoặc giới từ ngắn gọn bằng tiếng Việt"
}
`.trim();

    const response = await generateWithRetry(ai, {
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    if (!response.text) {
      return NextResponse.json({ error: 'Gemini không trả về kết quả.' }, { status: 500 });
    }

    const parsed = JSON.parse(response.text);

    const vocabPayload = {
      level: normalizeLevel(parsed.level || 'B1'),
      pos: String(parsed.pos || 'Nomen').trim(),
      german: String(parsed.german || query).trim(),
      form2: String(parsed.form2 || '-').trim() || '-',
      form3: String(parsed.form3 || '-').trim() || '-',
      vietnamese: String(parsed.vietnamese || '').trim(),
      example: takeSingleSentence(String(parsed.example || '')),
      note: String(parsed.note || '').trim(),
    };

    const targetGerman = normalizeGerman(vocabPayload.german);
    const targetLevel = normalizeLevel(vocabPayload.level);

    const { data: candidates, error: selectError } = await supabase
      .from('vocab_items')
      .select('id, level, pos, german, form2, form3, vietnamese, example, note')
      .ilike('german', vocabPayload.german);

    if (selectError) {
      return NextResponse.json({ error: selectError.message }, { status: 500 });
    }

    const matchedRow = (candidates || []).find(
      (row) =>
        normalizeGerman(row.german) === targetGerman &&
        normalizeLevel(row.level) === targetLevel
    );

    if (matchedRow) {
      return NextResponse.json({
        vocab: {
          ...matchedRow,
          example: takeSingleSentence(matchedRow.example || vocabPayload.example),
        },
        dbStatus: 'exists' as const,
      });
    }

    const { data: insertedRow, error: insertError } = await supabase
      .from('vocab_items')
      .insert([vocabPayload])
      .select('id, level, pos, german, form2, form3, vietnamese, example, note')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: existingRow, error: refetchError } = await supabase
          .from('vocab_items')
          .select('id, level, pos, german, form2, form3, vietnamese, example, note')
          .ilike('german', vocabPayload.german)
          .eq('level', vocabPayload.level)
          .maybeSingle();

        if (!refetchError && existingRow) {
          return NextResponse.json({
            vocab: {
              ...existingRow,
              example: takeSingleSentence(existingRow.example || vocabPayload.example),
            },
            dbStatus: 'exists' as const,
          });
        }
      }

      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      vocab: insertedRow,
      dbStatus: 'inserted' as const,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Lỗi xử lý tra cứu từ.' },
      { status: 500 }
    );
  }
  
}