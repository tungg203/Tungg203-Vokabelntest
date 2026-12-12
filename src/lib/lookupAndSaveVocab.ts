import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";

export interface VocabItemInput {
  level: string;
  pos: string;
  german: string;
  form2: string;
  form3: string;
  vietnamese: string;
  example: string;
  note: string;
}

export interface LookupResult {
  item: VocabItemInput;
  dbStatus: "inserted" | "exists";
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

function normalizeGerman(str = ""): string {
  return str.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeLevel(str = ""): string {
  return str.trim().toUpperCase();
}

function extractSingleSentence(text = ""): string {
  const cleaned = text.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const match = cleaned.match(/^.+?[.!?](?=\s|$)/);
  return match ? match[0].trim() : cleaned;
}

export async function lookupAndSaveVocab(rawInput: string): Promise<LookupResult> {
  const word = rawInput.trim();
  if (!word) {
    throw new Error("Vui lòng nhập từ tiếng Đức cần tra cứu.");
  }

  const prompt = `
Bạn là trợ lý từ điển tiếng Đức - Việt cho người học.
Hãy tra cứu từ/cụm từ tiếng Đức: "${word}"

Trả về CHỈ một object JSON hợp lệ (không markdown, không giải thích thêm) với đúng các khóa sau:
{
  "level": "A1 | A2 | B1 | B2",
  "pos": "Nomen | Verben | Adjektive | Adverbien | Präpositionen | Sonstiges",
  "german": "từ tiếng Đức chuẩn (với Nomen kèm mạo từ der/die/das; với Verben phản thân ghi sich ...)",
  "form2": "với Nomen: Genitiv (vd: des Tisches / der Tür); với Verben: Präteritum; khác: '-'",
  "form3": "với Nomen: Plural (vd: die Tische / '-'); với Verben: Perfekt (vd: hat gekauft / ist gefahren); khác: '-'",
  "vietnamese": "nghĩa tiếng Việt ngắn gọn, rõ ràng",
  "example": "CHỈ MỘT câu ví dụ tiếng Đức tự nhiên, đúng trình độ",
  "note": "ghi chú ngữ pháp, cách dùng hoặc giới từ ngắn gọn bằng tiếng Việt"
}
`.trim();

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error("Gemini không trả về dữ liệu tra cứu.");
  }

  const parsed = JSON.parse(rawText) as Partial<VocabItemInput>;

  const item: VocabItemInput = {
    level: normalizeLevel(parsed.level || "B1"),
    pos: String(parsed.pos || "Sonstiges").trim(),
    german: String(parsed.german || word).trim(),
    form2: String(parsed.form2 || "-").trim() || "-",
    form3: String(parsed.form3 || "-").trim() || "-",
    vietnamese: String(parsed.vietnamese || "").trim(),
    example: extractSingleSentence(String(parsed.example || "")),
    note: String(parsed.note || "").trim(),
  };

  // Kiểm tra trùng theo cặp (german, level) trong public.vocab_items
  const targetGerman = normalizeGerman(item.german);
  const targetLevel = normalizeLevel(item.level);

  const { data: candidates, error: selectError } = await supabase
    .from("vocab_items")
    .select("id, german, level")
    .ilike("german", item.german);

  if (selectError) {
    throw new Error(`Lỗi kiểm tra database: ${selectError.message}`);
  }

  const alreadyExists = (candidates || []).some(
    (row) =>
      normalizeGerman(row.german) === targetGerman &&
      normalizeLevel(row.level) === targetLevel
  );

  let dbStatus: "inserted" | "exists" = "exists";

  if (!alreadyExists) {
    const { error: insertError } = await supabase
      .from("vocab_items")
      .insert([item]);

    if (insertError) {
      throw new Error(`Lỗi thêm vào database: ${insertError.message}`);
    }
    dbStatus = "inserted";
  }

  return { item, dbStatus };
}