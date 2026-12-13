import type { ExamQuestionResult } from "@/lib/exam";
import { formatScore } from "@/lib/exam";

function verdict(q: ExamQuestionResult) {
  const answered =
    q.type === "mcq"
      ? Boolean(q.chosenKey)
      : (q.statements ?? []).some((s) => s.chosen !== null);
  if (q.correct) return { label: "Đúng", cls: "bg-green-100 text-green-800" };
  if (!answered)
    return { label: "Chưa làm", cls: "bg-surface-alt text-ink-muted" };
  return { label: "Sai", cls: "bg-red-100 text-red-800" };
}

const tf = (value: boolean | null) =>
  value === null ? "Chưa chọn" : value ? "Đúng" : "Sai";

/** Một câu ở màn kết quả: đề, đáp án đúng, lựa chọn của bạn, lời giải. */
export function ExamQuestionReview({
  question: q,
}: {
  question: ExamQuestionResult;
}) {
  const v = verdict(q);
  return (
    <article
      id={`q-${q.order}`}
      className="rounded-2xl border border-hairline bg-surface p-5"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold text-brand-900">Câu {q.number}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${v.cls}`}>
          {v.label}
        </span>
        <span className="ml-auto text-sm font-semibold text-ink-muted">
          {formatScore(q.points)} điểm
        </span>
      </header>

      {q.passage ? (
        <blockquote className="mt-3 border-l-4 border-brand-200 bg-brand-50 p-3 text-sm whitespace-pre-line">
          {q.passage}
          {q.passageSource ? (
            <footer className="mt-1 text-xs text-ink-muted">
              — {q.passageSource}
            </footer>
          ) : null}
        </blockquote>
      ) : null}
      <p className="mt-3 whitespace-pre-line">{q.stem}</p>

      {q.type === "mcq" ? (
        <ul className="mt-3 space-y-2">
          {(q.options ?? []).map((o) => {
            const isCorrect = o.key === q.correctKey;
            const isChosen = o.key === q.chosenKey;
            const cls = isCorrect
              ? "border-green-600 bg-green-50"
              : isChosen
                ? "border-red-600 bg-red-50"
                : "border-hairline";
            return (
              <li
                key={o.key}
                className={`flex gap-3 rounded-xl border px-3 py-2 text-sm ${cls}`}
              >
                <span className="font-bold">{o.key}.</span>
                <span className="flex-1">{o.text}</span>
                {isCorrect ? (
                  <span className="shrink-0 text-xs font-semibold text-green-700">
                    Đáp án đúng
                  </span>
                ) : null}
                {isChosen && !isCorrect ? (
                  <span className="shrink-0 text-xs font-semibold text-red-700">
                    Bạn chọn
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="mt-3 space-y-2">
          {(q.statements ?? []).map((s) => (
            <li
              key={s.key}
              className={`rounded-xl border px-3 py-2 text-sm ${
                s.correct
                  ? "border-green-600 bg-green-50"
                  : "border-red-600 bg-red-50"
              }`}
            >
              <div className="flex gap-3">
                <span className="font-bold">{s.key})</span>
                <span className="flex-1">{s.text}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 text-xs font-semibold">
                <span className="text-green-700">Đáp án: {tf(s.answer)}</span>
                <span className={s.correct ? "text-green-700" : "text-red-700"}>
                  Bạn chọn: {tf(s.chosen)}
                </span>
              </div>
              {s.explanation ? (
                <p className="mt-1.5 text-xs whitespace-pre-line text-ink-muted">
                  {s.explanation}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {q.explanation ? (
        <div className="mt-3 rounded-xl bg-surface-alt p-3 text-sm">
          <div className="text-xs font-bold tracking-wide text-brand-700 uppercase">
            Lời giải
          </div>
          <p className="mt-1 whitespace-pre-line">{q.explanation}</p>
        </div>
      ) : null}
    </article>
  );
}
