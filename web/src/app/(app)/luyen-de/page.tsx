import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/section";
import { buttonClass, PAGE } from "@/components/ui-classes";
import { getExamHistory, getExamPapers } from "@/lib/actions/exam";
import {
  formatDateTime,
  formatDuration,
  formatScore,
  type ExamHistoryItem,
  type ExamPaperSummary,
} from "@/lib/exam";

export const metadata = { title: "Luyện đề THPT — Lịch sử" };

export default async function ExamListPage() {
  let papers: ExamPaperSummary[] | null = null;
  let history: ExamHistoryItem[] = [];
  const [p, h] = await Promise.allSettled([getExamPapers(), getExamHistory()]);
  if (p.status === "fulfilled") papers = p.value;
  if (h.status === "fulfilled") history = h.value;

  const titleOf = new Map((papers ?? []).map((x) => [x.id, x]));

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow="Thi tốt nghiệp THPT"
        title="Luyện đề môn Lịch sử"
        description="Đề gồm 24 câu trắc nghiệm và 4 câu đúng/sai, 50 phút. Thi thử có đồng hồ, hoặc luyện tập thong thả rồi xem lời giải."
      />

      <h2 className="mt-7 mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase">
        Đề thi
      </h2>
      {papers === null ? (
        <Notice>Không tải được danh sách đề. Thử lại sau.</Notice>
      ) : papers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-200 bg-surface p-8 text-center">
          <p className="font-semibold text-brand-900">Chưa có đề nào</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">
            Các đề luyện thi sẽ xuất hiện ở đây khi được xuất bản. Quay lại sau
            nhé.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {papers.map((paper) => (
            <li
              key={paper.id}
              className="flex flex-col rounded-2xl border border-hairline bg-surface p-5"
            >
              <div className="text-xs font-semibold text-brand-700">
                Năm {paper.year} · Mã đề {paper.code}
              </div>
              <h3 className="mt-1 font-bold text-brand-900">{paper.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">
                {paper.questionCount} câu · {paper.durationMinutes} phút
              </p>
              <Link
                href={`/luyen-de/${paper.id}`}
                className={`${buttonClass.primary} mt-4`}
              >
                Làm đề
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-9 mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase">
        Lịch sử làm bài
      </h2>
      {history.length === 0 ? (
        <Notice>Bạn chưa nộp lượt nào.</Notice>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface">
          {history.map((item) => {
            const paper = titleOf.get(item.paperId);
            return (
              <li key={item.id}>
                <Link
                  href={`/luyen-de/ket-qua/${item.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-brand-50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-brand-900">
                      {paper ? paper.title : "Đề thi"}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {item.mode === "exam" ? "Thi thử" : "Luyện tập"}
                      {item.submittedAt
                        ? ` · ${formatDateTime(item.submittedAt)}`
                        : ""}
                      {` · ${formatDuration(item.durationSec)}`}
                    </span>
                  </span>
                  <span className="text-lg font-bold text-brand-700">
                    {formatScore(item.score)}
                    <span className="text-sm font-semibold text-ink-faint">
                      /{formatScore(item.maxScore)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
