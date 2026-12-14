import Link from "next/link";

import type { Era } from "@/lib/eras-link";

/** Thẻ lớn của một thời kỳ: ảnh nền tối dần, tên, năm, số liệu. */
export function EraHero({
  era,
  courseCount,
  href,
  label = "Khám phá thời kỳ →",
}: {
  era: Era;
  courseCount?: number;
  href: string;
  label?: string;
}) {
  const stats = [
    courseCount !== undefined ? `${courseCount} khoá học` : null,
    era.entityCount ? `${era.entityCount} nhân vật, sự kiện` : null,
  ].filter(Boolean);
  return (
    <Link
      href={href}
      className="group relative block overflow-hidden rounded-2xl bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {era.image ? (
        // Ảnh bìa đã in sẵn tên và năm, nên giữ nguyên khung ảnh (không đè chữ).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={era.image}
          alt=""
          className="block aspect-[16/7] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
        />
      ) : null}
      <span className="relative flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <span className="min-w-0">
          <span className={era.image ? "sr-only" : "block"}>
            <span className="block text-xs font-semibold tracking-wide text-brand-200 uppercase">
              Thời kỳ {era.order} · {era.start} – {era.end}
            </span>
            <span className="mt-1 block text-2xl font-bold tracking-tight text-white">
              {era.name}
            </span>
          </span>
          {stats.length ? (
            <span className="block text-sm text-white/85">
              {stats.join(" · ")}
            </span>
          ) : null}
        </span>
        <span className="inline-flex shrink-0 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white group-hover:bg-brand-300 group-hover:text-brand-900">
          {label}
        </span>
      </span>
    </Link>
  );
}
