import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CourseGrid } from '@/components/course-card';
import { PageHeader } from '@/components/page-header';
import { Notice } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { getExplore, text } from '@/lib/content';

/**
 * Một bộ sưu tập do biên tập viên chọn — `CollectionCoursesRoute` của app.
 *
 * API không có endpoint lấy một bộ sưu tập theo id: app cũng chỉ đọc lại dải
 * `curated` từ `/courses-explore` đã có trong tay. Web làm y vậy — bộ sưu tập
 * nào không còn trong phản hồi (bị gỡ, hết hạn, không nhắm tới người này) thì
 * coi như không tồn tại.
 */
export default async function CollectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const sections = await getExplore().then(
    (data) => data.sections ?? [],
    () => null,
  );
  const collection = sections?.find(
    (section) => section.type === 'curated' && section.id === id,
  );
  if (sections && !collection) notFound();

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          <Link href="/kham-pha" className="hover:underline">
            ← Khám phá · Bộ sưu tập
          </Link>
        }
        title={text(collection?.title) || 'Bộ sưu tập'}
        description={
          collection?.courses?.length
            ? `${collection.courses.length} khoá học`
            : undefined
        }
      />

      <div className="mt-5">
        {!collection ? (
          <Notice>Không tải được bộ sưu tập này.</Notice>
        ) : (collection.courses ?? []).length === 0 ? (
          <Notice>Bộ sưu tập này chưa có khoá học nào.</Notice>
        ) : (
          <CourseGrid courses={collection.courses ?? []} wide />
        )}
      </div>
    </div>
  );
}
