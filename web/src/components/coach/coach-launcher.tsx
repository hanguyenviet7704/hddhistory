'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { CoachChat } from './coach-chat';

/**
 * Nút Coach nổi ở góc dưới phải, mở khung trò chuyện trượt từ bên phải.
 *
 * Sống trong layout nên không dựng lại khi chuyển trang: `CoachChat` gắn ở lần
 * mở đầu tiên rồi giữ nguyên (chỉ ẩn đi), cuộc trò chuyện còn nguyên khi đóng
 * khung hay sang trang khác.
 */
export function CoachLauncher({ enabled = true }: { enabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  function show() {
    setMounted(true);
    setOpen(true);
  }

  function hide() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Admin tắt coach: không có nút, `?coach=1` cũng không mở gì.
  if (!enabled) return null;

  return (
    <>
      <Suspense fallback={null}>
        <OpenFromUrl onOpen={show} />
      </Suspense>

      {!open ? (
        // Dưới md, toast điểm danh chiếm cả bề ngang ở bottom-6 — nhích nút lên.
        <div className="fixed right-4 bottom-24 z-30 flex items-end gap-2 md:right-6 md:bottom-6">
          <button
            ref={button}
            type="button"
            onClick={show}
            aria-label="Mở Coach lịch sử"
            aria-expanded={open}
            aria-controls="coach-panel"
            className="relative flex size-14 items-center justify-center rounded-full bg-brand-300 text-brand-900 shadow-lg ring-4 ring-brand-300/30 transition hover:bg-brand-200"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
            </svg>
          </button>
        </div>
      ) : null}

      {mounted ? (
        <div
          id="coach-panel"
          ref={panel}
          role="dialog"
          aria-modal="false"
          aria-label="Coach lịch sử"
          tabIndex={-1}
          hidden={!open}
          className="fixed inset-0 z-50 flex flex-col bg-surface-alt shadow-2xl outline-none md:top-16 md:left-auto md:w-[440px] md:border-l md:border-hairline"
        >
          <div className="flex items-center gap-2 bg-brand-900 px-4 py-3">
            <p className="flex-1 font-bold text-brand-50">Coach lịch sử</p>
            <button
              type="button"
              onClick={hide}
              aria-label="Thu khung Coach"
              className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <p className="border-b border-hairline px-4 py-1.5 text-xs text-ink-faint">
            Trả lời từ tư liệu lịch sử của app, có ghi nguồn.
          </p>
          <div className="min-h-0 flex-1">
            <CoachChat />
          </div>
        </div>
      ) : null}
    </>
  );
}

/** `?coach=1` trên bất kỳ trang nào mở khung, rồi gỡ tham số khỏi địa chỉ. */
function OpenFromUrl({ onOpen }: { onOpen: () => void }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const wanted = params.get('coach') === '1';

  useEffect(() => {
    if (!wanted) return;
    onOpen();
    const rest = new URLSearchParams(params.toString());
    rest.delete('coach');
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [wanted, onOpen, params, pathname, router]);

  return null;
}
