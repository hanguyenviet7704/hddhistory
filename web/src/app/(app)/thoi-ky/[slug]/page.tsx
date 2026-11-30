import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CourseCard } from '@/components/course-card';
import { EntityTile } from '@/components/entity-tile';
import { EraTimeline } from '@/components/eras/era-timeline';
import { Notice, SectionHeader } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { getCoursesByCategory, type Course } from '@/lib/content';
import { getEras, type Era } from '@/lib/eras';
import type { KgEntitySummary } from '@/lib/kg';
import { searchEntities } from '@/lib/knowledge-graph';

export default async function EraPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Chỉ 404 khi danh sách thời kỳ tải được mà không có slug này; API hỏng
  // thì báo lỗi, đừng nói với người học là trang không tồn tại.
  const eras = await getEras().catch(() => null);
  if (!eras) {
    return (
      <div className={`${PAGE} pt-6 pb-10`}>
        <Notice>Không tải được thời kỳ này lúc này. Bạn thử tải lại trang sau ít phút.</Notice>
      </div>
    );
  }
  const index = eras.findIndex((item) => item.slug === slug);
  if (index < 0) notFound();
  const era = eras[index];
  const prev = eras[index - 1] ?? null;
  const next = eras[index + 1] ?? null;

  // Mỗi khối tự chịu lỗi: đồ thị hỏng vẫn hiện khoá học và ngược lại.
  const byType = (type: string, limit: number) =>
    searchEntities('', { periodId: era.id, type }, limit).catch(() => null);
  const [courses, figures, events, places, organizations] = await Promise.all([
    era.categoryId
      ? getCoursesByCategory(era.categoryId).then(
          (page) => page.items,
          () => null,
        )
      : Promise.resolve([] as Course[]),
    byType('figure', 50),
    byType('event', 50),
    byType('place', 30),
    byType('organization', 30),
  ]);

  const stats = [
    courses ? `${courses.length} khoá` : null,
    era.entityCount ? `${era.entityCount} nhân vật, sự kiện` : null,
  ].filter(Boolean);
  const browse = (type: string) =>
    `/tra-cuu?thoi-ky=${encodeURIComponent(era.id)}&loai=${type}`;

  return (
    <div className={`${PAGE} pt-5`}>
      {eras.length ? <EraTimeline eras={eras} activeSlug={era.slug} compact /> : null}

      <header className="mt-4 overflow-hidden rounded-2xl bg-brand-900">
        {era.image ? (
          // Ảnh bìa đã in sẵn tên và năm — giữ nguyên khung, chữ thật để sr-only.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={era.image}
            alt=""
            className="block aspect-[16/6] w-full object-cover"
          />
        ) : null}
        <div className="px-5 py-4 md:px-8">
          <p
            className={
              era.image
                ? 'sr-only'
                : 'text-xs font-semibold tracking-wide text-brand-200 uppercase'
            }
          >
            Thời kỳ {era.order} · {era.start} – {era.end}
          </p>
          <h1
            className={
              era.image
                ? 'sr-only'
                : 'mt-1 text-3xl font-bold tracking-tight text-white md:text-4xl'
            }
          >
            {era.name}
          </h1>
          {stats.length ? (
            <p className="text-sm font-medium text-white/90">
              {stats.join(' · ')}
            </p>
          ) : null}
        </div>
      </header>

      <div className="mt-2 grid gap-6 lg:grid-cols-[2fr_1fr] lg:gap-8">
        <div className="min-w-0">
          <SectionHeader title="Khoá học" />
          {courses === null ? (
            <Notice>Không tải được khoá học của thời kỳ này.</Notice>
          ) : courses.length === 0 ? (
            <Notice>Chưa có khoá học cho thời kỳ này</Notice>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {courses.map((course) => (
                <CourseCard key={course._id} course={course} />
              ))}
            </div>
          )}

          <SectionHeader
            title="Sự kiện"
            href={events?.length ? browse('event') : undefined}
          />
          <EntityBlock
            items={events}
            empty="Chưa có sự kiện nào cho thời kỳ này."
          />
        </div>

        <aside className="min-w-0">
          <SectionHeader
            title="Nhân vật nổi bật"
            href={figures?.length ? browse('figure') : undefined}
          />
          <EntityBlock
            items={figures?.slice(0, 8) ?? null}
            empty="Chưa có nhân vật nào cho thời kỳ này."
          />
          <ChipBlock title="Địa danh" items={places} href={browse('place')} />
          <ChipBlock
            title="Tổ chức"
            items={organizations}
            href={browse('organization')}
          />
        </aside>
      </div>

      <nav
        aria-label="Thời kỳ trước và sau"
        className="mt-10 grid gap-3 border-t border-hairline pt-6 sm:grid-cols-2"
      >
        {prev ? <EraLink era={prev} direction="prev" /> : <span />}
        {next ? <EraLink era={next} direction="next" /> : null}
      </nav>
    </div>
  );
}

function EntityBlock({
  items,
  empty,
}: {
  items: KgEntitySummary[] | null;
  empty: string;
}) {
  if (items === null) return <Notice>Không tải được dữ liệu tra cứu.</Notice>;
  if (items.length === 0) return <Notice>{empty}</Notice>;
  return (
    <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
      {items.map((item) => (
        <EntityTile
          key={item.id}
          id={item.id}
          type={item.type}
          name={item.name}
          date={item.date}
        />
      ))}
    </ul>
  );
}

function ChipBlock({
  title,
  items,
  href,
}: {
  title: string;
  items: KgEntitySummary[] | null;
  href: string;
}) {
  if (!items?.length) return null;
  return (
    <section>
      <SectionHeader title={title} href={href} />
      <ul className="flex flex-wrap gap-2">
        {items.slice(0, 16).map((item) => (
          <li key={item.id}>
            <Link
              href={`/thuc-the/${encodeURIComponent(item.id)}`}
              className="inline-flex rounded-full border border-brand-200 bg-surface px-3 py-1 text-sm text-ink hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EraLink({ era, direction }: { era: Era; direction: 'prev' | 'next' }) {
  const isNext = direction === 'next';
  return (
    <Link
      href={`/thoi-ky/${era.slug}`}
      className={`rounded-xl border border-hairline bg-surface p-4 transition hover:border-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${isNext ? 'text-right' : ''}`}
    >
      <span className="block text-xs text-ink-faint">
        {isNext ? 'Thời kỳ sau →' : '← Thời kỳ trước'}
      </span>
      <span className="mt-0.5 block font-semibold text-brand-900">
        {era.name}
      </span>
      <span className="block text-xs text-ink-muted">
        {era.start} – {era.end}
      </span>
    </Link>
  );
}
