import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ExamQuestionReview } from "@/components/exam/exam-question-review";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/section";
import { buttonClass, PAGE } from "@/components/ui-classes";
import { getExamAttempt } from "@/lib/actions/exam";
import { ApiError } from "@/lib/api";
import {
  formatDuration,
  formatScore,
  type ExamAttempt,
  type ExamResult,
} from "@/lib/exam";

function isResult(value: ExamResult | ExamAttempt): value is ExamResult {
  return "questions" in value && Array.isArray(value.questions);
}

export default async function ExamResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ sai?: string }>;
}) {
  const { attemptId } = await params;
  const { sai } = await searchParams;

  let data: ExamResult | ExamAttempt;
  try {
    data = await getExamAttempt(attemptId);
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      notFound();
    }
    throw error;
  }
  // Lượt còn đang làm dở: quay lại trang làm bài của đề đó.
  if (!isResult(data)) redirect(`/luyen-de/${data.paperId}`);

  const onlyWrong = sai === "1";
  const shown = onlyWrong
    ? data.questions.filter((q) => !q.correct)
    : data.questions;
  const mcq = shown.filter((q) => q.type === "mcq");
  const tf = shown.filter((q) => q.type === "true_false");
  const pending = !data.answerVerified || data.explanationStatus === "ai_draft";
  const wrongCount = data.questions.filter((q) => !q.correct).length;

  const tab = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold transition ${
      active
        ? "bg-brand-900 text-white"
        : "border border-hairline bg-surface text-brand-900 hover:bg-brand-50"
    }`;

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={`Kết quả · Mã đề ${data.code}`}
        title={data.title}
        actions={
          <Link href="/luyen-de" className={buttonClass.secondary}>
            Về danh sách đề
          </Link>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-brand-900 p-5 text-white sm:col-span-1">
          <div className="text-xs font-semibold tracking-wide text-brand-200 uppercase">
            Tổng điểm
          </div>
          <div className="mt-1 text-4xl font-bold">
            {formatScore(data.score)}
            <span className="text-xl font-semibold text-brand-200">
              /{formatScore(data.maxScore)}
            </span>
          </div>
          <div className="mt-1 text-sm text-brand-100">
            Thời gian: {formatDuration(data.durationSec)}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface p-5">
          <div className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
            Phần I · Trắc nghiệm
          </div>
          <div className="mt-1 text-2xl font-bold text-brand-900">
            {formatScore(data.mcqScore)}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface p-5">
          <div className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
            Phần II · Đúng/Sai
          </div>
          <div className="mt-1 text-2xl font-bold text-brand-900">
            {formatScore(data.trueFalseScore)}
          </div>
        </div>
      </section>

      {pending ? (
        <p className="mt-3 text-xs text-ink-muted">
          Lời giải đang chờ giáo viên duyệt.
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link
          href={`/luyen-de/ket-qua/${attemptId}`}
          className={tab(!onlyWrong)}
          aria-current={!onlyWrong ? "true" : undefined}
        >
          Tất cả câu
        </Link>
        <Link
          href={`/luyen-de/ket-qua/${attemptId}?sai=1`}
          className={tab(onlyWrong)}
          aria-current={onlyWrong ? "true" : undefined}
        >
          Chỉ câu sai ({wrongCount})
        </Link>
      </div>

      {shown.length === 0 ? (
        <div className="mt-4">
          <Notice>Bạn làm đúng tất cả các câu. Tuyệt vời!</Notice>
        </div>
      ) : null}

      {mcq.length > 0 ? (
        <>
          <h2 className="mt-7 mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase">
            Phần I · Trắc nghiệm
          </h2>
          <div className="space-y-4">
            {mcq.map((q) => (
              <ExamQuestionReview key={q.order} question={q} />
            ))}
          </div>
        </>
      ) : null}
      {tf.length > 0 ? (
        <>
          <h2 className="mt-7 mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase">
            Phần II · Đúng/Sai
          </h2>
          <div className="space-y-4">
            {tf.map((q) => (
              <ExamQuestionReview key={q.order} question={q} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
