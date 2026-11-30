'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const ITEMS = [
  { href: '/ho-so', label: 'Hồ sơ' },
  { href: '/tien-do', label: 'Tiến độ' },
  { href: '/bai-cua-toi', label: 'Bài của tôi' },
  { href: '/cai-dat', label: 'Cài đặt' },
] as const;

/** Nút tên người dùng mở danh sách lối vào tài khoản. Đóng bằng Esc hoặc bấm ra ngoài. */
export function AccountMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const display = name || 'Tài khoản';
  const initial = display.trim().charAt(0).toUpperCase() || '?';

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const itemClass =
    'block px-4 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50 focus:bg-brand-50 focus:outline-none';

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm font-semibold text-brand-100 transition hover:bg-white/10 hover:text-white"
      >
        <span
          aria-hidden
          className="flex size-8 items-center justify-center rounded-full bg-brand-300 font-bold text-brand-900"
        >
          {initial}
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{display}</span>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-hairline bg-surface py-1 shadow-lg"
        >
          {ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              {item.label}
            </Link>
          ))}
          <div className="my-1 border-t border-hairline" />
          <a href="/dang-xuat" role="menuitem" className={itemClass}>
            Đăng xuất
          </a>
        </div>
      ) : null}
    </div>
  );
}
