import { NextRequest, NextResponse } from 'next/server';
import { aiError, streamResult, readBody, reserve, gate } from '@/lib/gemini';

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
    const body = await readBody(req);
    const query = typeof body?.query === 'string' ? body.query.trim() : '';

    if (!query) {
      return NextResponse.json({ error: 'Vui lòng nhập từ cần tra cứu.' }, { status: 400 });
    }

    const key=normalizeGerman(query.normalize('NFC'));
    if (query.length>100||!/[a-zäöüß]/i.test(query)||/[\r\n<>{}@]/.test(query))
      return NextResponse.json({error:'Hãy nhập từ hoặc cụm từ tối đa 100 ký tự.'},{status:400});
    const cached=await reserve(req,'lookup',key);
    if(cached.vocab) return NextResponse.json(cached);
    const prompt = `Từ điển Đức-Việt. Trả JSON đúng thứ tự, ngắn gọn:
{"vietnamese":"nghĩa Việt","german":"từ chuẩn kèm mạo từ hoặc sich nếu cần","level":"A1|A2|B1|B1+|B2","pos":"Nomen|Verben|Adjektive|Adverbien|Präpositionen|Konjunktionen|Komposita|Feste Verbindungen","form2":"Genitiv hoặc Präteritum hoặc -","form3":"Plural hoặc Perfekt hoặc -","example":"một câu tiếng Đức","note":"cách dùng tiếng Việt"}. Từ: ${JSON.stringify(query)}`;
    return await streamResult(req,cached.id,prompt,'vietnamese',async parsed=>{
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

      if (!vocabPayload.vietnamese || !vocabPayload.example || typeof parsed.german!=='string' ||
          !vocabPayload.german || vocabPayload.german.length>150 ||
          !['Nomen','Verben','Adjektive','Adverbien','Präpositionen','Konjunktionen','Komposita','Feste Verbindungen'].includes(vocabPayload.pos) ||
          !['A1','A2','B1','B1+','B2'].includes(vocabPayload.level) ||
          Object.values(vocabPayload).some(value=>value.length>600)) throw new Error();
      return gate('store',{key,word:vocabPayload});
    });
  } catch(error) {return aiError(error)}
}
