import { NextRequest, NextResponse } from 'next/server';
import { aiError, streamResult, readBody, reserve } from '@/lib/gemini';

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
    const body = await readBody(req);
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

    const {id}=await reserve(req,'grammar');
    const prompt = `Sửa ngữ pháp, chính tả và độ tự nhiên tiếng Đức. Giữ nguyên ý. Trả JSON đúng thứ tự:
{"corrected_text":"toàn văn đã sửa","is_correct":boolean,"overall_assessment":"Chuẩn tự nhiên|Đúng ngữ pháp nhưng chưa tự nhiên|Có lỗi ngữ pháp","natural_alternative":"cách nói tự nhiên bằng tiếng Đức","errors":[{"original":"lỗi","correction":"sửa","rule":"quy tắc","explanation":"giải thích ngắn tiếng Việt"}],"summary_note":"mẹo ngắn tiếng Việt"}. Không lỗi dùng []. Văn bản: ${JSON.stringify(text)}`;
    return await streamResult(req,id,prompt,'corrected_text',(parsed:GrammarCheckResult)=>{
      if(typeof parsed.is_correct!=='boolean'||typeof parsed.corrected_text!=='string'||!parsed.corrected_text.trim()||
        !Array.isArray(parsed.errors)||parsed.errors.some(e=>!e||[e.original,e.correction,e.rule,e.explanation].some(v=>typeof v!=='string'))) throw new Error();
      return {
        is_correct:parsed.is_correct,corrected_text:parsed.corrected_text.trim(),
        overall_assessment:String(parsed.overall_assessment || (parsed.is_correct?'Chuẩn tự nhiên':'Có lỗi ngữ pháp')),
        natural_alternative:String(parsed.natural_alternative||''),errors:parsed.errors,summary_note:String(parsed.summary_note||'')
      };
    });
  } catch(error) {return aiError(error)}
}
