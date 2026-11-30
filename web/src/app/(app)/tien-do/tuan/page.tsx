import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { PAGE } from '@/components/ui-classes';

import { rowCard } from '@/components/account/link-classes';
import { formatWeekRange } from '@/components/progress/format';
import { Notice } from '@/components/section';
import { getWeekRecapArchive } from '@/lib/progress';

/** "Sổ hành trình": mọi tuần đã gói lại, mới nhất trước. Tuần không học không có ở đây. */
export default async function WeekRecapArchivePage({
  searchParams,
}: {
  searchParams: Promise<{ trang?: string | string[] }>;
}) {
  const { trang } = await searchParams;
  const page = Math.max(1, Number(typeof trang === 'string' ? trang : 1) || 1);
  const archive = await getWeekRecapArchive(page).catch(() => null);

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          <Link href="/tien-do" className="hover:underline">
            ← Tiến độ
          </Link>
        }
        title="Sổ hành trình"
        description="Những tuần bạn đã đi qua"
      />

      <div className="mt-6">
        {archive === null ? (
          <Notice>Không tải được hành trình của bạn.</Notice>
        ) : archive.items.length === 0 ? (
          <Notice>Chưa có tuần nào trong sổ tay của bạn.</Notice>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {archive.items.map((week) => (
              <li key={week.id}>
                <Link href={`/tien-do/tuan/${week.id}`} className={rowCard}>
                  <span className="flex-1">
                    <span className="block font-semibold text-ink">
                      Tuần {week.weekNumber}
                    </span>
                    <span className="block text-sm text-ink-muted">
                      {formatWeekRange(week.weekStart, week.weekEnd)}
                    </span>
                  </span>
                  <span aria-hidden className="text-brand-700">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {archive && archive.totalPages > 1 ? (
        <nav
          aria-label="Phân trang"
          className="mt-4 flex items-center justify-between text-sm"
        >
          {page > 1 ? (
            <Link
              href={`/tien-do/tuan?trang=${page - 1}`}
              className="font-semibold text-brand-700 hover:underline"
            >
              ← Mới hơn
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-faint">
            Trang {page}/{archive.totalPages}
          </span>
          {page < archive.totalPages ? (
            <Link
              href={`/tien-do/tuan?trang=${page + 1}`}
              className="font-semibold text-brand-700 hover:underline"
            >
              Cũ hơn →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
