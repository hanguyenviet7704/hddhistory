import Link from "next/link";
import { notFound } from "next/navigation";

import { Badges } from "@/components/learning/badges";
import { CourseFeedbackPopup } from "@/components/feedback/course-feedback-popup";
import { KeypointBadgeProgress } from "@/components/learning/keypoint-badge-progress";
import { StreakStrip } from "@/components/learning/streak-strip";
import { Notice, SectionHeader } from "@/components/section";
import { buttonClass, PAGE } from "@/components/ui-classes";
import { ApiError } from "@/lib/api";
import {
  getBadgeProgress,
  getLesson,
  getRoadmap,
  keypointHref,
  locateKeypoint,
  roadmapNodeRows,
  roadmapStops,
  stopNeighbours,
  text,
  type BadgeProgress,
  type RoadmapStop,
} from "@/lib/content";
import { getKeypoint, getLearningItems } from "@/lib/learning";
import { getStreak } from "@/lib/progress";

/**
 * Màn hoàn thành một keypoint — tương ứng `KeypointCompleteRoute` của app:
 * chuỗi ngày vừa được tính, huy hiệu khoá đã tiến tới đâu, và lối đi tiếp
 * (phần kế trong bài → bài kế trong lộ trình → về lộ trình khi đã hết).
 */
export default async function KeypointCompletePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ bai?: string }>;
}) {
  const { id } = await params;
  const { bai: lessonId } = await searchParams;

  let keypoint;
  try {
    keypoint = await getKeypoint(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const [lesson, streak, items] = await Promise.all([
    lessonId ? getLesson(lessonId).catch(() => null) : Promise.resolve(null),
    getStreak().catch(() => null),
    getLearningItems(id).then(
      (page) => page.items,
      () => [],
    ),
  ]);
  const courseId = lesson?.courseId;

  const [roadmap, badges] = courseId
    ? await Promise.all([
        getRoadmap(courseId).catch(() => null),
        getBadgeProgress(courseId).catch(() => [] as BadgeProgress[]),
      ])
    : [null, [] as BadgeProgress[]];

  const stops = roadmapStops(roadmap);
  const { index, next } = stopNeighbours(stops, id);
  // Ưu tiên phần CHƯA xong kế tiếp — người học quay lại ôn một phần cũ thì
  // "tiếp theo" phải là chỗ họ đang dở, không phải phần đã học rồi.
  const upcoming: RoadmapStop | null =
    (index >= 0
      ? stops.slice(index + 1).find((s) => s.keypoint.progess !== "done")
      : null) ??
    stops.find((s) => s.keypoint.progess !== "done") ??
    null;
  const courseDone = stops.length > 0 && !upcoming;
  const lessonDone =
    (lesson?.keypoints?.length ?? 0) > 0 &&
    lesson!.keypoints!.every((k) => k.progess === "done");
  const target = upcoming ?? (courseDone ? null : next);

  // Huy hiệu của cấp độ chứa keypoint vừa xong (thẻ tiến độ như app).
  const place = locateKeypoint(roadmap, id);
  const levelBadge =
    (place?.level.level
      ? badges.find((b) => b.level === place.level.level)
      : undefined) ?? (badges.length === 1 ? badges[0] : undefined);

  // "Luyện tập ngay": luyện nói của nút nếu có, không thì quay lại bài tập
  // của chính phần này. Không có gì để luyện thì không hiện nút.
  const outputRow =
    place && courseId
      ? roadmapNodeRows(place.node, courseId).find((r) => r.kind === "output")
      : undefined;
  const hasExercise = items.some((item) => (item.questions?.length ?? 0) > 0);
  const practiceHref =
    outputRow && outputRow.kind !== "lesson"
      ? outputRow.href
      : hasExercise
        ? `${keypointHref(id, lessonId)}#luyen-tap`
        : null;

  return (
    <article className={`${PAGE} pt-6 pb-10`}>
      <div className="rounded-2xl border border-hairline bg-surface px-5 py-8 text-center md:py-12">
        <span
          aria-hidden
          className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-600 text-2xl font-bold text-white"
        >
          ✓
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-brand-900 md:text-3xl">
          {courseDone
            ? "Hoàn thành khoá học!"
            : lessonDone
              ? "Hoàn thành bài học!"
              : "Hoàn thành phần học!"}
        </h1>
        <p className="mt-1 text-ink-muted">{text(keypoint.title)}</p>

        {levelBadge ? <KeypointBadgeProgress badge={levelBadge} /> : null}

        {courseId && lessonId ? (
          <CourseFeedbackPopup
            type="complete"
            courseId={courseId}
            lessonId={lessonId}
            keypointId={id}
          />
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {practiceHref ? (
            <Link href={practiceHref} className={buttonClass.primary}>
              Luyện tập ngay
            </Link>
          ) : null}
          {target ? (
            <Link
              href={keypointHref(target.keypoint._id, target.lesson._id)}
              className={
                practiceHref ? buttonClass.secondary : buttonClass.primary
              }
            >
              {target.lesson._id === lessonId
                ? "Sang phần tiếp theo"
                : "Sang bài tiếp theo"}
            </Link>
          ) : null}
          {courseId ? (
            <Link
              href={`/khoa-hoc/${encodeURIComponent(courseId)}`}
              className={target ? buttonClass.secondary : buttonClass.primary}
            >
              Quay lại lộ trình
            </Link>
          ) : (
            <Link href="/" className={buttonClass.secondary}>
              Về trang chủ
            </Link>
          )}
          {courseDone ? (
            <Link href="/kham-pha" className={buttonClass.secondary}>
              Khám phá khoá học khác
            </Link>
          ) : null}
        </div>
        {target ? (
          <p className="mt-3 text-sm text-ink-faint">
            Tiếp theo:{" "}
            {text(target.keypoint.title) || text(target.lesson.title)}
          </p>
        ) : null}
      </div>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <section className="min-w-0">
          <SectionHeader title="Chuỗi ngày" />
          {streak ? (
            <>
              <StreakStrip streak={streak} />
              {streak.currentStreak > 0 ? (
                <p
                  role="status"
                  className="mt-2 text-sm font-semibold text-emerald-700"
                >
                  Hôm nay bạn đã có mặt!
                </p>
              ) : null}
            </>
          ) : (
            <Notice>Không tải được chuỗi ngày học.</Notice>
          )}
        </section>
        <div className="min-w-0">
          <Badges badges={badges} title="Huy hiệu khoá học" narrow />
        </div>
      </div>
    </article>
  );
}
