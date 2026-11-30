import Link from 'next/link';
import { notFound } from 'next/navigation';

import { VideoLessonView } from '@/components/learning/video-lesson-view';
import { PageHeader } from '@/components/page-header';
import { Notice } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { ApiError } from '@/lib/api';
import { text } from '@/lib/content';
import {
  getVideoLesson,
  getVideoNotes,
  type VideoLesson,
  type VideoNote,
} from '@/lib/video-lesson';

export default async function VideoLessonPage({
  params,
}: {
  params: Promise<{ courseId: string; nodeId: string; lessonId: string }>;
}) {
  const { courseId, nodeId, lessonId } = await params;

  let lesson: VideoLesson;
  try {
    lesson = await getVideoLesson(lessonId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  // Ghi chú hỏng không được chặn cả bài: xem video vẫn được.
  let notes: VideoNote[] = [];
  let notesFailed = false;
  try {
    notes = await getVideoNotes({ courseId, nodeId, lessonId });
  } catch {
    notesFailed = true;
  }

  const url = lesson.video?.url?.trim() ?? '';
  const title = text(lesson.title) || 'Bài học video';
  const roadmap = `/khoa-hoc/${encodeURIComponent(courseId)}`;

  return (
    <article className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          <Link href={roadmap} className="hover:underline">
            ← Lộ trình khoá học
          </Link>
        }
        title={title}
        description={text(lesson.description) || undefined}
      />
      {url ? (
        <>
          {notesFailed ? (
            <div className="mb-4">
              <Notice>Chưa tải được ghi chú. Tải lại trang để thử lại.</Notice>
            </div>
          ) : null}
          <VideoLessonView
            scope={{ courseId, nodeId, lessonId }}
            title={title}
            url={url}
            thumbnail={lesson.video?.thumbnail || lesson.image}
            summary={text(lesson.video?.summary) || undefined}
            notes={notes}
            alreadyDone={lesson.progess === 'done'}
          />
        </>
      ) : (
        <Notice>Hiện chưa thể mở bài học video này.</Notice>
      )}
    </article>
  );
}
