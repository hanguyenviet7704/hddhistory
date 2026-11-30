import Link from "next/link";

import type { Era } from "@/lib/eras-link";

import { ScrollActiveEra } from "./scroll-active-era";

/**
 * Dải 12 thời kỳ trên một trục ngang. Màn rộng vừa một hàng; màn hẹp cuộn
 * ngang BÊN TRONG dải (trang không bị cuộn ngang).
 */
export function EraTimeline({
  eras,
  activeSlug,
  compact = false,
}: {
  eras: Era[];
  activeSlug?: string;
  compact?: boolean;
}) {
  return (
    <nav aria-label="Dòng thời gian các thời kỳ" className="relative">
      <ol className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {eras.map((era) => {
          const active = era.slug === activeSlug;
          return (
            <li
              key={era.id}
              className={`relative shrink-0 snap-start ${
                compact ? "w-28" : "w-32 lg:w-auto lg:min-w-0 lg:flex-1"
              }`}
            >
              {/* Đoạn trục nối từng mốc — ghép lại thành một đường liền. */}
              <span
                aria-hidden
                className={`absolute right-0 -left-2 h-0.5 bg-brand-200 ${
                  compact ? "top-5" : "top-[30px]"
                }`}
              />
              <Link
                href={`/thoi-ky/${era.slug}`}
                aria-current={active ? "page" : undefined}
                className={`group relative flex flex-col items-center rounded-xl px-1 py-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  active ? "bg-brand-100" : "hover:bg-brand-100/60"
                }`}
              >
                <span
                  className={`relative block shrink-0 overflow-hidden rounded-full border-2 bg-brand-100 ${
                    compact ? "size-8" : "size-12"
                  } ${active ? "border-brand ring-2 ring-brand-300" : "border-surface"}`}
                >
                  {era.image ? (
                    // Ảnh tĩnh của API, tên miền theo môi trường.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={era.image}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center text-xs font-bold text-brand-700">
                      {era.order}
                    </span>
                  )}
                </span>
                <span
                  className={`mt-1.5 line-clamp-2 text-xs leading-snug font-semibold ${
                    active ? "text-brand-900" : "text-ink"
                  }`}
                >
                  {era.name}
                </span>
                {compact ? null : (
                  <span className="mt-0.5 text-[11px] text-ink-faint">
                    {era.start} – {era.end}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
      {activeSlug ? <ScrollActiveEra /> : null}
    </nav>
  );
}
