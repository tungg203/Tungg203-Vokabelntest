import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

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

export interface GrammarErrorDetail {
  original: string;
  correction: string;
  rule: string;
  explanation: string;
}

export interface GrammarCheckResult {
  is_correct: boolean;
  overall_assessment: 'Chuẩn tự nhiên' | 'Đúng ngữ pháp nhưng chưa tự nhiên' | 'Có lỗi ngữ pháp';
  corrected_text: string;
  natural_alternative: string;
  errors: GrammarErrorDetail[];
  summary_note: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!text) {
      return NextResponse.json(
        { error: 'Vui lòng nhập câu hoặc đoạn văn tiếng Đức cần kiểm tra.' },
        { status: 400 }
      );
    }

    if (text.length > 2000) {
      return NextResponse.json(
        { error: 'Đoạn văn quá dài (tối đa 2.000 ký tự mỗi lần kiểm tra).' },
        { status: 400 }
      );
    }

    const prompt = `
Bạn là giáo viên tiếng Đức bản ngữ giàu kinh nghiệm dạy người Việt (từ A1 đến B2).
Hãy kiểm tra ngữ pháp, chính tả, trật tự từ (Wortstellung), cách chia động từ (Konjugation), cách (Kasus: Nominativ, Akkusativ, Dativ, Genitiv), mạo từ/giới từ và độ tự nhiên của đoạn văn tiếng Đức sau:

"""
${text}
"""

Trả về CHỈ một object JSON hợp lệ (không markdown, không giải thích thêm ngoài JSON) với cấu trúc chính xác sau:
{
  "is_correct": true hoặc false (true chỉ khi câu hoàn toàn đúng ngữ pháp và chính tả),
  "overall_assessment": "Chuẩn tự nhiên" | "Đúng ngữ pháp nhưng chưa tự nhiên" | "Có lỗi ngữ pháp",
  "corrected_text": "Toàn bộ câu/đoạn văn đã được sửa đúng ngữ pháp, chính tả và dấu câu",
  "natural_alternative": "Một cách diễn đạt tự nhiên hơn theo văn phong người Đức bản xứ (nếu câu đã chuẩn tự nhiên thì có thể giữ nguyên hoặc gợi ý biến thể hay)",
  "errors": [
    {
      "original": "cụm từ hoặc từ bị sai trong bản gốc",
      "correction": "cụm từ đã sửa đúng",
      "rule": "tên quy tắc ngữ pháp ngắn gọn (vd: Chia động từ, Kasus sau giới từ, Trật tự từ mệnh đề phụ, Chính tả/Viết hoa danh từ...)",
      "explanation": "giải thích rõ ràng bằng tiếng Việt tại sao sai và vì sao sửa như vậy"
    }
  ],
  "summary_note": "Nhận xét tổng quan ngắn gọn và mẹo ghi nhớ bằng tiếng Việt"
}
Lưu ý: Nếu đoạn văn không có lỗi nào, mảng "errors" để rỗng [].
`.trim();

    const response = await generateWithRetry(ai, {
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    if (!response.text) {
      return NextResponse.json(
        { error: 'Gemini không trả về dữ liệu kiểm tra ngữ pháp.' },
        { status: 500 }
      );
    }

    const parsed = JSON.parse(response.text) as GrammarCheckResult;

    return NextResponse.json({
      is_correct: Boolean(parsed.is_correct),
      overall_assessment:
        parsed.overall_assessment || (parsed.is_correct ? 'Chuẩn tự nhiên' : 'Có lỗi ngữ pháp'),
      corrected_text: String(parsed.corrected_text || text).trim(),
      natural_alternative: String(parsed.natural_alternative || '').trim(),
      errors: Array.isArray(parsed.errors) ? parsed.errors : [],
      summary_note: String(parsed.summary_note || '').trim(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Đã xảy ra lỗi khi kiểm tra ngữ pháp.' },
      { status: 500 }
    );
  }
}