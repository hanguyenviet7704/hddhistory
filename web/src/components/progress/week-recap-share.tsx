'use client';

import { useEffect, useState } from 'react';

import { buttonClass } from '@/components/ui-classes';

export interface RecapImageData {
  range: string;
  message: string;
  days: { label: string; active: boolean }[];
  stats: { label: string; value: number }[];
}

const W = 1080;
const H = 1350;

/** Ngắt dòng theo bề rộng đo được — canvas không tự xuống dòng. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Vẽ tấm tổng kết tuần thành PNG ngay trên trình duyệt — tấm `week_recap_poster`
 * của app có nút chia sẻ ảnh. Vẽ thẳng bằng canvas (không chụp DOM) nên không
 * cần thư viện và chữ tiếng Việt dùng đúng phông Poppins đã tải của trang.
 */
async function render(data: RecapImageData): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ vẽ ảnh.');
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';

  // Nền nâu–vàng của thương hiệu.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#3b2412');
  bg.addColorStop(1, '#7a4b1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3d9a4';
  ctx.font = `700 44px ${font}`;
  ctx.fillText('HDDhistory', W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 64px ${font}`;
  ctx.fillText('Tổng kết tuần', W / 2, 230);
  ctx.fillStyle = '#f3d9a4';
  ctx.font = `500 36px ${font}`;
  ctx.fillText(data.range, W / 2, 290);

  // Lời động viên.
  ctx.fillStyle = '#fff8ea';
  ctx.font = `500 40px ${font}`;
  wrap(ctx, data.message, W - 200).forEach((l, i) =>
    ctx.fillText(l, W / 2, 400 + i * 58),
  );

  // Bảy ngày.
  const gap = (W - 160) / 7;
  data.days.forEach((d, i) => {
    const x = 80 + gap * i + gap / 2;
    const y = 720;
    ctx.beginPath();
    ctx.arc(x, y, 50, 0, Math.PI * 2);
    ctx.fillStyle = d.active ? '#c8962e' : 'rgba(255,255,255,0.15)';
    ctx.fill();
    ctx.fillStyle = d.active ? '#ffffff' : '#d9c7a8';
    ctx.font = `700 30px ${font}`;
    ctx.fillText(d.label, x, y + 11);
  });

  // Bốn con số.
  const cell = (W - 160) / 2;
  data.stats.forEach((s, i) => {
    const x = 80 + (i % 2) * cell;
    const y = 840 + Math.floor(i / 2) * 210;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.roundRect(x + 10, y, cell - 20, 180, 28);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 76px ${font}`;
    ctx.fillText(String(s.value), x + cell / 2, y + 100);
    ctx.fillStyle = '#f3d9a4';
    ctx.font = `500 32px ${font}`;
    ctx.fillText(s.label, x + cell / 2, y + 150);
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh.'))),
      'image/png',
    ),
  );
}

export function WeekRecapShare({
  data,
  fileName,
}: {
  data: RecapImageData;
  fileName: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Chỉ biết sau khi gắn: máy chủ không có `navigator`, đọc lúc dựng sẽ lệch
  // HTML giữa máy chủ và trình duyệt.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- navigator chỉ có ở trình duyệt
    setCanShare(typeof navigator.share === 'function');
  }, []);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const url = URL.createObjectURL(await render(data));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    setBusy(true);
    setError(null);
    try {
      const file = new File([await render(data)], fileName, {
        type: 'image/png',
      });
      const payload = navigator.canShare?.({ files: [file] })
        ? { files: [file], title: 'Tổng kết tuần HDDhistory' }
        : { title: 'Tổng kết tuần HDDhistory', text: data.message };
      await navigator.share(payload);
    } catch (e) {
      // Người dùng tự đóng bảng chia sẻ thì không phải lỗi.
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className={buttonClass.secondary}
      >
        Tải ảnh
      </button>
      {canShare ? (
        <button
          type="button"
          onClick={share}
          disabled={busy}
          className={buttonClass.primary}
        >
          Chia sẻ
        </button>
      ) : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
