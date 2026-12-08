import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const level = (searchParams.get('level') || 'ALL').trim().toUpperCase();
    const pos = (searchParams.get('pos') || 'ALL').trim().toUpperCase();
    const rawCount = Number(searchParams.get('count') || 15);
    const count = Number.isFinite(rawCount) ? Math.min(Math.max(rawCount, 5), 50) : 15;

    const sheetUrl = process.env.GOOGLE_SHEET_VOCAB_URL;
    if (!sheetUrl) {
      return NextResponse.json(
        { error: 'Thiếu cấu hình biến môi trường GOOGLE_SHEET_VOCAB_URL' },
        { status: 500 }
      );
    }

    const res = await fetch(sheetUrl, { cache: 'no-store' });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Không tải được dữ liệu từ Google Sheet (HTTP ${res.status})` },
        { status: 502 }
      );
    }

    const rawData = await res.json();
    const rawItems = Array.isArray(rawData)
      ? rawData
      : Array.isArray(rawData?.items)
        ? rawData.items
        : null;

    if (!rawItems) {
      return NextResponse.json(
        { error: 'Dữ liệu trả về từ Google Sheet không đúng định dạng danh sách' },
        { status: 502 }
      );
    }

    const filtered = rawItems
      .map((item: any) => ({
        ...item,
        german: typeof item?.german === 'string' ? item.german.trim() : '',
        vietnamese: typeof item?.vietnamese === 'string' ? item.vietnamese.trim() : '',
        level: typeof item?.level === 'string' ? item.level.trim().toUpperCase() : '',
        pos: typeof item?.pos === 'string' ? item.pos.trim().toUpperCase() : '',
      }))
      .filter((item: any) => {
        const okLevel = level === 'ALL' || item.level === level;
        const okPos = pos === 'ALL' || item.pos === pos;
        return okLevel && okPos && Boolean(item.german) && Boolean(item.vietnamese);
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

    return NextResponse.json({
      questions,
      vocabList: pool,
      totalPool: filtered.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Lỗi máy chủ khi tải từ vựng' },
      { status: 500 }
    );
  }
}