import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const level = searchParams.get('level') || 'ALL';
    const pos = searchParams.get('pos') || 'ALL';
    const count = Math.min(Math.max(Number(searchParams.get('count') || 15), 5), 50);

    const sheetUrl = process.env.GOOGLE_SHEET_VOCAB_URL;
    if (!sheetUrl) {
      return NextResponse.json({ error: 'Thiếu GOOGLE_SHEET_VOCAB_URL trong .env.local' }, { status: 500 });
    }

    const res = await fetch(sheetUrl, { cache: 'no-store' });
    if (!res.ok) {
      return NextResponse.json({ error: 'Không tải được dữ liệu từ Google Sheet' }, { status: 502 });
    }

    const rawItems = await res.json();
    const filtered = rawItems.filter((item: any) => {
      const okLevel = level === 'ALL' || item.level === level;
      const okPos = pos === 'ALL' || item.pos === pos;
      return okLevel && okPos && item.german && item.vietnamese;
    });

    const pool = [...filtered];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const questions = pool.slice(0, count).map((item: any, idx: number) => {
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

    return NextResponse.json({ questions, totalPool: filtered.length });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Lỗi server' }, { status: 500 });
  }
}