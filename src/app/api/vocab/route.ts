import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const level = (searchParams.get('level') || 'ALL').trim().toUpperCase();
    const pos = (searchParams.get('pos') || 'ALL').trim().toUpperCase();
    const rawCount = Number(searchParams.get('count') || 15);
    const count = Number.isFinite(rawCount) ? Math.min(Math.max(rawCount, 5), 50) : 15;

    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ppsvpaurnsxoathmlzzc.supabase.co/rest/v1/')
      .trim()
      .replace(/\/rest\/v1\/?$/, '')
      .replace(/\/+$/, '');
    const supabaseAnonKey = (
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_LHnlqVzwQnsaRs80HFk4gg_KdZtSiQA'
    ).trim();

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { error: 'Thiếu cấu hình biến môi trường NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY' },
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

    const filtered = (rawItems || [])
      .map((item: any) => ({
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

    const questions = pool.slice(0, count).map((item, idx) => {
      const mode = idx % 3;
      let typeLabel = 'Dịch Đức – Việt';
      let prompt = `Dịch sang tiếng Việt (nêu rõ sắc thái/loại từ nếu cần): "${item.german}"`;

      if (mode === 1) {
        typeLabel = 'Dịch Việt – Đức';
        prompt = `Dịch sang tiếng Đức (kèm Artikel + Plural nếu là danh từ, hoặc 3 dạng nếu là động từ): "${item.vietnamese}"`;
      } else if (mode === 2) {
        typeLabel = 'Đặt câu ứng dụng';
        prompt = `Đặt một câu tiếng Đức hoàn chỉnh với: "${item.german}" (${item.vietnamese})`;
      }

      return {
        questionNumber: idx + 1,
        typeLabel,
        vocab: item,
        prompt,
      };
    });

    return NextResponse.json({
      questions,
      vocabList: pool,
      totalPool: filtered.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Lỗi máy chủ khi tải từ vựng từ Supabase' },
      { status: 500 }
    );
  }
}