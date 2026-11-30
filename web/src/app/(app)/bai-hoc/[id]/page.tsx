import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ProgressMark,
  progressLabel,
} from "@/components/learning/progress-mark";
import { PageHeader } from "@/components/page-header";
import { Notice, SectionHeader } from "@/components/section";
import { buttonClass, PAGE } from "@/components/ui-classes";
import { ApiError } from "@/lib/api";
import {
  getLesson,
  keypointHref,
  text,
  type LessonDetail,
} from "@/lib/content";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Bài học tự mang danh sách keypoint kèm trạng thái học của người đang xem,
  // nên một lời gọi là đủ cho cả nội dung lẫn dấu đã xong/chưa xong.
  let lesson: LessonDetail;
  try {
    lesson = await getLesson(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const keypoints = lesson.keypoints ?? [];
  const done = keypoints.filter((k) => k.progess === "done").length;
  const next = keypoints.find((k) => k.progess !== "done");

  return (
    <article className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          lesson.courseId ? (
            <Link
              href={`/khoa-hoc/${encodeURIComponent(lesson.courseId)}`}
              className="hover:underline"
            >
              ← Lộ trình khoá học
            </Link>
          ) : (
            "Bài học"
          )
        }
        title={text(lesson.title) || "Bài học"}
        description={text(lesson.description) || undefined}
      />

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="min-w-0 lg:col-start-2 lg:row-start-1">
          <div className="mt-5 rounded-2xl border border-hairline bg-surface p-4 lg:sticky lg:top-20">
            {keypoints.length > 0 ? (
              <LessonProgress done={done} total={keypoints.length} />
            ) : null}
            {next ? (
              <Link
                href={keypointHref(next._id, id)}
                className={`${buttonClass.primary} mt-4 w-full`}
              >
                {done > 0 ? "Tiếp tục học" : "Bắt đầu bài học"}
              </Link>
            ) : keypoints.length > 0 ? (
              <p className="mt-3 font-semibold text-emerald-700">
                Bạn đã học xong bài này.
              </p>
            ) : (
              <p className="text-sm text-ink-muted">
                Bài học chưa có nội dung.
              </p>
            )}
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <SectionHeader title="Nội dung" />
          {keypoints.length === 0 ? (
            <Notice>Bài học này chưa có nội dung.</Notice>
          ) : (
            <ol className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
              {keypoints.map((keypoint, index) => (
                <li key={keypoint._id}>
                  <Link
                    href={keypointHref(keypoint._id, id)}
                    className="flex gap-3 px-4 py-3 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                  >
                    <ProgressMark state={keypoint.progess} order={index + 1} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">
                        {text(keypoint.title) || `Phần ${index + 1}`}
                      </span>
                      {text(keypoint.description) ? (
                        <span className="mt-0.5 block text-sm text-ink-muted">
                          {text(keypoint.description)}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-xs text-ink-faint">
                        {progressLabel(keypoint.progess)}
                        {keypoint.estimateCompleTimeNumber
                          ? ` · ~${keypoint.estimateCompleTimeNumber} phút`
                          : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </article>
  );
}

function LessonProgress({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-ink">Tiến độ</span>
        <span className="text-ink-muted">
          Đã xong {done}/{total} phần
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100"
        role="progressbar"
        aria-label="Tiến độ bài học"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
