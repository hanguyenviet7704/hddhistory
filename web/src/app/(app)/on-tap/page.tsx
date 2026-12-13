import { SpacedReviewFlow } from "@/components/practice/spaced-review-flow";
import { Notice } from "@/components/section";
import { getSpacedReviewToday, type SpacedReviewToday } from "@/lib/practice";
import { spacedSessionQuestions } from "@/lib/practice-scoring";
import { PAGE } from "@/components/ui-classes";
import { PageHeader } from "@/components/page-header";

/** "thứ Năm, 6/11" — ngày ôn kế tiếp theo giờ Việt Nam. */
function formatDue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export default async function SpacedReviewPage() {
  let today: SpacedReviewToday | null = null;
  try {
    today = await getSpacedReviewToday();
  } catch {
    today = null;
  }

  // Như `SpacedReviewCubit.refresh`: giữ thứ tự hạn sớm nhất, bỏ câu không vẽ
  // được, nhớ `questionKey` của từng câu để gửi kết quả theo câu.
  const { questions, questionKeys } = spacedSessionQuestions(
    today?.questions ?? [],
  );

  const nextDue = today?.nextDueAt ? formatDue(today.nextDueAt) : "";

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow="Ôn tập ngắt quãng"
        title="Ôn tập"
        description="Củng cố bài học trước khi quên — mỗi câu bạn đã làm được hỏi lại thưa dần khi bạn đã nhớ."
      />
      <div className="mt-6 max-w-3xl">
        {today === null ? (
          <Notice>Không tải được phần ôn tập hôm nay.</Notice>
        ) : questions.length === 0 ? (
          <Notice>
            Hôm nay không có gì cần ôn.
            {nextDue
              ? ` Lần ôn tiếp theo: ${nextDue}.`
              : " Làm bài tập trong bài học hoặc luyện đề để có câu ôn tập."}
          </Notice>
        ) : (
          <SpacedReviewFlow
            questions={questions}
            questionKeys={questionKeys}
          />
        )}
      </div>
    </div>
  );
}
