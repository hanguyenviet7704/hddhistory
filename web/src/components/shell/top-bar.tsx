'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { PAGE } from '@/components/ui-classes';

import { AccountMenu } from './account-menu';

/** Các mục chính. `match` là những tiền tố đường dẫn cũng tính là đang ở mục đó. */
const NAV = [
  { href: '/', label: 'Thời kỳ', match: ['/thoi-ky'] },
  { href: '/kham-pha', label: 'Khám phá', match: [] },
  { href: '/tra-cuu', label: 'Tra cứu', match: ['/thuc-the'] },
  { href: '/thu-vien', label: 'Thư viện', match: [] },
  { href: '/on-tap', label: 'Ôn tập', match: [] },
  { href: '/luyen-de', label: 'Luyện đề', match: [] },
  { href: '/cong-dong', label: 'Cộng đồng', match: [] },
] as const;

function isActive(pathname: string, item: (typeof NAV)[number]) {
  const prefixes: readonly string[] = [
    ...(item.href === '/' ? [] : [item.href]),
    ...item.match,
  ];
  if (item.href === '/' && pathname === '/') return true;
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Thanh trên toàn chiều ngang: logo, các mục chính, tài khoản; dưới md gập vào nút menu. */
export function TopBar({ name }: { name: string }) {
  const pathname = usePathname();
  // Nhớ menu được mở ở trang nào: chuyển trang là menu tự đóng.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const menuOpen = openAt === pathname;
  const setMenuOpen = (open: boolean) => setOpenAt(open ? pathname : null);

  // Esc đóng menu điện thoại.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenAt(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 w-full bg-brand-900 shadow-sm">
      <div className={`${PAGE} flex h-16 items-center gap-4`}>
        <button
          type="button"
          aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen(!menuOpen)}
          className="-ml-2 rounded-lg p-2 text-brand-100 hover:bg-white/10 lg:hidden"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            {menuOpen ? (
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            )}
          </svg>
        </button>

        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <Image
            src="/logo-trong-dong.svg"
            alt=""
            width={32}
            height={32}
            priority
          />
          <span className="font-bold tracking-tight text-brand-50">
            HDD<span className="text-brand-300">history</span>
          </span>
        </Link>

        <nav
          aria-label="Điều hướng chính"
          className="hidden h-full flex-1 justify-center lg:flex"
        >
          <ul className="flex h-full items-stretch gap-1">
            {NAV.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href} className="flex">
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center border-b-2 px-3 whitespace-nowrap text-sm font-semibold transition ${
                      active
                        ? 'border-brand-300 text-white'
                        : 'border-transparent text-brand-200 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto lg:ml-0">
          <AccountMenu name={name} />
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          aria-label="Điều hướng chính"
          className="border-t border-white/10 bg-brand-900 lg:hidden"
        >
          <ul className={`${PAGE} py-2`}>
            {NAV.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`block rounded-lg px-3 py-3 font-semibold ${
                      active
                        ? 'bg-white/10 text-white'
                        : 'text-brand-100 hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
