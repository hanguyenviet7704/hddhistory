import Link from 'next/link';

import { CourseGrid } from '@/components/course-card';
import { PageHeader } from '@/components/page-header';
import { Notice } from '@/components/section';
import { buttonClass, PAGE } from '@/components/ui-classes';
import { getCoursesByCategory, text } from '@/lib/content';
import { getEras, type Era } from '@/lib/eras';
import { getCategoryList } from '@/lib/learning';

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // API không có endpoint lấy một chủ đề theo id, nên tìm trong danh sách —
  // danh sách chỉ vài chục bản ghi nên rẻ hơn là thêm một route mới ở server.
  const [categories, courses, eras] = await Promise.all([
    getCategoryList().then((page) => page.items, () => []),
    getCoursesByCategory(id).then(
      (page) => page.items,
      () => null,
    ),
    getEras().catch(() => [] as Era[]),
  ]);

  const category = categories.find((item) => item._id === id);
  // Chủ đề gắn với một thời kỳ thì dẫn sang trang thời kỳ đó.
  const era = eras.find((item) => item.categoryId === id) ?? null;

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          <Link href="/kham-pha" className="hover:underline">
            ← Khám phá · Chủ đề
          </Link>
        }
        title={text(category?.title) || 'Chủ đề'}
        description={text(category?.description) || undefined}
        actions={
          era ? (
            <Link href={`/thoi-ky/${era.slug}`} className={buttonClass.secondary}>
              Thời kỳ {era.name} · {era.start} – {era.end}
            </Link>
          ) : undefined
        }
      />

      <div className="mt-6">
        {courses === null ? (
          <Notice>Không tải được khoá học của chủ đề này.</Notice>
        ) : courses.length === 0 ? (
          <Notice>Chủ đề này chưa có khoá học nào.</Notice>
        ) : (
          <CourseGrid courses={courses} wide />
        )}
      </div>
    </div>
  );
}
