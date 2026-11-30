import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Badges } from '@/components/learning/badges';
import {
  ProgressMark,
  progressLabel,
} from '@/components/learning/progress-mark';
import { RecordCourseView } from '@/components/learning/record-course-view';
import { SaveCourseButton } from '@/components/learning/save-course-button';
import { Notice, SectionHeader } from '@/components/section';
import { buttonClass, PAGE } from '@/components/ui-classes';
import { getCourseWarmUp } from '@/lib/practice';
import { filterUsableWarmUpQuestions } from '@/lib/practice-scoring';
import { ApiError } from '@/lib/api';
import {
  getBadgeProgress,
  getCourse,
  getCourseLessons,
  getRoadmap,
  getSavedCourseIds,
  keypointHref,
  nextUnfinished,
  roadmapNodeRows,
  roadmapStops,
  text,
  type BadgeProgress,
  type Lesson,
  type RoadmapLevel,
  type RoadmapRow,
} from '@/lib/content';

export default async function CoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let course;
  try {
    course = await getCourse(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  // Lộ trình (kèm trạng thái học), huy hiệu và dấu trang là ba phần độc lập:
  // hỏng phần nào thì phần đó tự rút lui, phần đầu khoá học vẫn hiện.
  const [roadmap, badges, savedIds, warmUp] = await Promise.all([
    getRoadmap(id).catch(() => null),
    getBadgeProgress(id).catch(() => [] as BadgeProgress[]),
    getSavedCourseIds().catch(() => null),
    getCourseWarmUp(id).catch(() => null),
  ]);
  // Như app: tới hạn khởi động thì nút chính là "Khởi động ngay" — ôn lại bài
  // trước rồi mới học tiếp. Chỉ khi có câu làm được trên web.
  const warmUpDue =
    warmUp?.isDue === true &&
    filterUsableWarmUpQuestions(warmUp.previousLesson?.questions ?? []).length >
      0;

  const stops = roadmapStops(roadmap);
  const hasRoadmap = stops.length > 0;
  // Không có lộ trình (khoá cũ, hoặc API lỗi) thì quay về danh sách bài phẳng
  // như trước — vẫn học được, chỉ không có trạng thái.
  const lessons = hasRoadmap
    ? null
    : await getCourseLessons(id).then(
        (page) => page.items,
        () => null,
      );

  const doneCount = stops.filter((s) => s.keypoint.progess === 'done').length;
  const next = nextUnfinished(stops);
  const started = stops.some(
    (s) => s.keypoint.progess && s.keypoint.progess !== 'not_started',
  );
  const description =
    text(roadmap?.courseDescription) || text(course.description);

  const lessonCount = course.numberOfLesson ?? lessons?.length ?? 0;

  return (
    <article className={`${PAGE} pt-6 pb-10`}>
      <RecordCourseView courseId={id} />

      <header className="flex flex-wrap items-start gap-4 border-b border-hairline pb-5 sm:flex-nowrap sm:items-end">
        {course.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.image}
            alt=""
            className="size-20 shrink-0 rounded-2xl border border-hairline object-cover md:size-28"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <Link
            href="/kham-pha"
            className="text-xs font-semibold tracking-wide text-brand-700 uppercase hover:underline"
          >
            ← Khám phá · Khoá học
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight break-words text-brand-900 md:text-3xl">
            {text(course.title) || 'Khoá học'}
          </h1>
          <p className="mt-1 text-sm text-ink-faint">
            {lessonCount} bài học
            {course.author ? ` · ${course.author}` : ''}
          </p>
        </div>
        {savedIds ? (
          <div className="basis-full sm:basis-auto sm:shrink-0">
            <SaveCourseButton courseId={id} saved={savedIds.includes(id)} />
          </div>
        ) : null}
      </header>

      <div className="mt-2 grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="min-w-0 lg:col-start-2 lg:row-start-1">
          <div className="mt-5 space-y-4 lg:sticky lg:top-20">
            {hasRoadmap ? (
              <div className="rounded-2xl border border-hairline bg-surface p-4">
                <CourseProgress done={doneCount} total={stops.length} />
                {next && warmUpDue ? (
                  <Link
                    href={`/khoi-dong/khoa-hoc/${encodeURIComponent(id)}`}
                    className={`${buttonClass.primary} mt-4 w-full flex-wrap`}
                  >
                    Khởi động ngay
                    <span className="font-normal opacity-90">
                      · ôn lại bài trước
                    </span>
                  </Link>
                ) : next ? (
                  <Link
                    href={keypointHref(next.keypoint._id, next.lesson._id)}
                    className={`${buttonClass.primary} mt-4 w-full flex-wrap text-center`}
                  >
                    {started ? 'Tiếp tục học' : 'Bắt đầu học'}
                    <span className="font-normal opacity-90">
                      · {text(next.keypoint.title) || text(next.lesson.title)}
                    </span>
                  </Link>
                ) : (
                  <p className="mt-3 font-semibold text-emerald-700">
                    Bạn đã hoàn thành khoá học này.
                  </p>
                )}
              </div>
            ) : null}

            <dl className="hidden grid-cols-2 gap-3 rounded-2xl lg:grid border border-hairline bg-surface p-4 text-sm">
              <div>
                <dt className="text-ink-faint">Bài học</dt>
                <dd className="mt-0.5 text-lg font-bold text-brand-900">
                  {lessonCount}
                </dd>
              </div>
              {hasRoadmap ? (
                <div>
                  <dt className="text-ink-faint">Phần đã xong</dt>
                  <dd className="mt-0.5 text-lg font-bold text-brand-900">
                    {doneCount}/{stops.length}
                  </dd>
                </div>
              ) : null}
              {course.author ? (
                <div className="col-span-2">
                  <dt className="text-ink-faint">Tác giả</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {course.author}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="hidden lg:block">
              <Badges badges={badges} narrow />
            </div>
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {description ? (
            <p className="mt-5 max-w-3xl leading-relaxed text-ink">
              {description}
            </p>
          ) : null}

          <SectionHeader title="Lộ trình" />
          {hasRoadmap ? (
            <RoadmapView levels={roadmap?.levels ?? []} courseId={id} />
          ) : lessons === null ? (
            <Notice>Không tải được danh sách bài học.</Notice>
          ) : lessons.length === 0 ? (
            <Notice>Khoá học này chưa có lộ trình.</Notice>
          ) : (
            <ol className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
              {lessons.map((lesson, index) => (
                <PlainLessonRow
                  key={lesson._id}
                  lesson={lesson}
                  order={index + 1}
                />
              ))}
            </ol>
          )}

          <div className="lg:hidden">
            <Badges badges={badges} />
          </div>
        </div>
      </div>
    </article>
  );
}

function CourseProgress({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-ink">Tiến độ</span>
        <span className="text-ink-muted">
          {done}/{total} phần · {percent}%
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100"
        role="progressbar"
        aria-label="Tiến độ khoá học"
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

function RoadmapView({
  levels,
  courseId,
}: {
  levels: RoadmapLevel[];
  courseId: string;
}) {
  // Đánh số bài liên tục qua các cấp độ — tính trước rồi mới vẽ, vì đếm dồn
  // trong lúc render là thứ React Compiler cấm.
  const numbered = levels.map((level) =>
    (level.nodes ?? []).flatMap((node, nodeIndex) =>
      roadmapNodeRows(node, courseId).map((row) => ({
        key: `${node.id ?? nodeIndex}-${row.kind}-${row.lesson._id}`,
        row,
      })),
    ),
  );
  const offsets = numbered.map((_, index) =>
    numbered.slice(0, index).reduce((sum, rows) => sum + rows.length, 0),
  );

  return (
    <div className="space-y-5">
      {levels.map((level, levelIndex) => (
        <section key={level.id ?? levelIndex}>
          {levels.length > 1 ? (
            <h3 className="mb-2 font-semibold text-brand-900">
              Cấp độ {levelIndex + 1}
              {text(level.titleBadge) ? ` · ${text(level.titleBadge)}` : ''}
            </h3>
          ) : null}
          <ol className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
            {numbered[levelIndex].map((row, rowIndex) => (
              <RoadmapLessonRow
                key={row.key}
                row={row.row}
                order={offsets[levelIndex] + rowIndex + 1}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/**
 * Một bài trong lộ trình. Bài chỉ có một keypoint thì mở thẳng trình đọc —
 * giống nút Bắt đầu trên lộ trình của app — thay vì bắt đi qua một trang bài
 * học chỉ có đúng một dòng.
 */
const SPECIAL_LABELS = {
  video: 'Video',
  roleplay: 'Nhập vai',
  output: 'Luyện nói',
} as const;

function RoadmapLessonRow({ row, order }: { row: RoadmapRow; order: number }) {
  const { lesson } = row;
  const keypoints = lesson.keypoints ?? [];
  const special = row.kind === 'lesson' ? null : row;
  const readable =
    special !== null || !lesson.type || lesson.type === 'lesson';
  const title =
    text(lesson.title) || (special ? SPECIAL_LABELS[special.kind] : `Bài ${order}`);

  const body = (
    <>
      <ProgressMark state={lesson.progess} order={order} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        {text(lesson.description) ? (
          <span className="mt-0.5 block line-clamp-2 text-sm text-ink-muted">
            {text(lesson.description)}
          </span>
        ) : null}
        <span className="mt-1 block text-xs text-ink-faint">
          {special
            ? `${SPECIAL_LABELS[special.kind]} · ${progressLabel(lesson.progess)}`
            : readable
              ? `${progressLabel(lesson.progess)}${
                  keypoints.length > 1 ? ` · ${keypoints.length} phần` : ''
                }`
              : 'Chỉ có trên ứng dụng di động'}
        </span>
      </span>
    </>
  );

  if (!readable) {
    return <li className="flex gap-3 px-4 py-3 opacity-70">{body}</li>;
  }

  const href = special
    ? special.href
    : keypoints.length === 1
      ? keypointHref(keypoints[0]._id, lesson._id)
      : `/bai-hoc/${encodeURIComponent(lesson._id)}`;

  return (
    <li>
      <Link
        href={href}
        className="flex gap-3 px-4 py-3 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        {body}
      </Link>
    </li>
  );
}

function PlainLessonRow({ lesson, order }: { lesson: Lesson; order: number }) {
  return (
    <li>
      <Link
        href={`/bai-hoc/${encodeURIComponent(lesson._id)}`}
        className="flex gap-3 px-4 py-3 transition hover:bg-brand-50"
      >
        <ProgressMark order={order} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">
            {text(lesson.title) || `Bài ${order}`}
          </span>
          {text(lesson.description) ? (
            <span className="mt-0.5 block line-clamp-2 text-sm text-ink-muted">
              {text(lesson.description)}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}
