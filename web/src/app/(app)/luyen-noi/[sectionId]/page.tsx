import Link from 'next/link';

import { PageHeader } from '@/components/page-header';
import { OutputPracticeChat } from '@/components/practice/output-practice-chat';
import { Notice } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { findRoadmapNode, getCourse, getRoadmap, text } from '@/lib/content';
import {
  getOutputPracticeConversation,
  getOutputPracticeMessages,
  getOutputPracticeUsage,
} from '@/lib/output-practice';

/**
 * Luyện nói của một nút lộ trình (`output-practice/:sectionId` của app).
 *
 * `sectionId` là id nút lộ trình. `?khoa=` là khoá chứa nút — chỉ để hiện
 * tên bài và đường quay về; thiếu nó trang vẫn luyện được.
 */
export default async function OutputPracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ sectionId: string }>;
  searchParams: Promise<{ khoa?: string }>;
}) {
  const { sectionId: raw } = await params;
  const { khoa: courseId } = await searchParams;
  // Id nút có dấu cách, dấu tiếng Việt và "::" — tham số đến còn mã hoá.
  let sectionId = raw;
  try {
    sectionId = decodeURIComponent(raw);
  } catch {
    // giữ nguyên
  }

  const [conversation, usage, roadmap, course] = await Promise.all([
    getOutputPracticeConversation(sectionId),
    getOutputPracticeUsage(sectionId),
    courseId ? getRoadmap(courseId).catch(() => null) : null,
    courseId ? getCourse(courseId).catch(() => null) : null,
  ]);

  const node = findRoadmapNode(roadmap, sectionId);
  const title =
    text(node?.output?.title) || text(node?.title) || 'Luyện nói';
  const description =
    text(node?.output?.description) ||
    'Trò chuyện với trợ lý về nội dung vừa học để ghi nhớ lâu hơn.';

  const history =
    conversation.ok && conversation.data
      ? await getOutputPracticeMessages(conversation.data._id)
      : null;

  return (
    // Đệm dưới trên màn hẹp: nút Coach nổi góc phải không được che ô gửi.
    <div className={`${PAGE} pt-6 pb-24 lg:pb-10`}>
      <PageHeader
        eyebrow={
          courseId ? (
            <Link
              href={`/khoa-hoc/${encodeURIComponent(courseId)}`}
              className="hover:underline"
            >
              ← {text(course?.title) || 'Khoá học'}
            </Link>
          ) : (
            'Luyện nói'
          )
        }
        title={title}
        description={description}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {conversation.ok ? (
            <OutputPracticeChat
              key={sectionId}
              sectionId={sectionId}
              initialConversation={conversation.data}
              initialMessages={history?.ok ? history.data.items : []}
              initialPages={
                history?.ok
                  ? {
                      current: history.data.currentPage,
                      total: history.data.totalPages,
                    }
                  : { current: 1, total: 1 }
              }
              initialUsage={usage.ok ? usage.data : null}
            />
          ) : (
            <Notice>
              Hiện chưa thể mở bài luyện tập này. {conversation.error}
            </Notice>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-hairline bg-surface p-4">
            <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
              Cách luyện
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink">
              <li>Đọc câu hỏi của trợ lý.</li>
              <li>Trả lời bằng lời của bạn — ngắn cũng được.</li>
              <li>Khi có gợi ý, chọn hướng đi tiếp theo.</li>
              <li>Cuối lượt, chọn kết thúc hoặc bắt đầu lượt mới.</li>
            </ol>
          </section>
          {node && node.lessons?.length ? (
            <section className="rounded-2xl border border-hairline bg-surface p-4">
              <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
                Ôn lại trước khi luyện
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {node.lessons.map((lesson) => (
                  <li key={lesson._id}>
                    <Link
                      href={`/bai-hoc/${encodeURIComponent(lesson._id)}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {text(lesson.title) || 'Bài học'}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
