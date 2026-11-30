'use client';

import { useActionState, useEffect, useRef, useState } from 'react';

import { FormMessage, SubmitButton } from '@/components/ui';
import { buttonClass, inputClass } from '@/components/ui-classes';
import { submitIssueReport } from '@/lib/actions/issue-report';

// Lời lấy từ `assets/i18n/vi/lesson_report.yaml` của app.
const REASONS = [
  ['INACCURATE_CONTENT', 'Nội dung không chính xác'],
  ['DIFFERENT_FROM_PREVIEW', 'Khác với xem trước'],
  ['CONFUSING_EXPLANATION', 'Giải thích khó hiểu'],
  ['TRANSLATION_ERROR', 'Lỗi dịch thuật'],
  ['HARD_TO_READ', 'Khó đọc'],
] as const;

/**
 * Nút "Báo cáo vấn đề" + hộp thoại báo lỗi một phần học (report_issue_sheet
 * của app). Hộp thoại là `<dialog>` gốc: Esc đóng, tiêu điểm bị giữ bên trong.
 */
export function ReportIssueButton({
  lessonId,
  courseId,
  keypointId,
  subject,
}: {
  lessonId: string;
  courseId?: string;
  keypointId?: string;
  /** Tên thứ đang bị báo cáo, hiện ở dòng "Đang báo cáo". */
  subject: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(submitIssueReport, null);
  const [hideStatus, setHideStatus] = useState(false);

  // Gửi xong: đóng hộp, xoá form, báo cảm ơn bên cạnh nút.
  useEffect(() => {
    if (state?.ok) {
      dialogRef.current?.close();
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <>
      <button
        type="button"
        className={buttonClass.ghost}
        onClick={() => {
          setHideStatus(false);
          dialogRef.current?.showModal();
        }}
      >
        <span aria-hidden>⚑</span> Báo cáo vấn đề
      </button>
      {state?.ok && !hideStatus ? (
        <p role="status" className="text-sm font-medium text-emerald-700">
          Đã gửi báo cáo. Cảm ơn bạn!
        </p>
      ) : null}

      <dialog
        ref={dialogRef}
        aria-labelledby="report-issue-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-hairline bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
      >
        <form ref={formRef} action={action} className="space-y-4 p-5 md:p-6">
          <input type="hidden" name="lessonId" value={lessonId} />
          {courseId ? <input type="hidden" name="courseId" value={courseId} /> : null}
          {keypointId ? (
            <input type="hidden" name="keypointId" value={keypointId} />
          ) : null}

          <div className="flex items-start justify-between gap-3">
            <h2 id="report-issue-title" className="text-lg font-bold text-brand-900">
              Báo cáo vấn đề
            </h2>
            <button
              type="button"
              aria-label="Đóng"
              className={buttonClass.ghost}
              onClick={() => {
                setHideStatus(true);
                dialogRef.current?.close();
              }}
            >
              ✕
            </button>
          </div>

          <div className="rounded-xl bg-surface-alt p-3">
            <p className="text-xs font-semibold text-ink-faint">Đang báo cáo</p>
            <p className="mt-0.5 font-semibold text-ink">{subject}</p>
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold text-ink">
              Tại sao bạn báo cáo bài học này?
            </legend>
            <div className="space-y-1.5">
              {REASONS.map(([value, label]) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-hairline px-3 py-2 has-[:checked]:border-brand has-[:checked]:bg-brand-50"
                >
                  <input
                    type="checkbox"
                    name="reasons"
                    value={value}
                    className="size-4 accent-brand"
                  />
                  <span className="text-sm">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-1.5 block font-semibold text-ink">
              Cho chúng tôi biết thêm
            </span>
            <textarea
              name="comment"
              rows={3}
              maxLength={2000}
              placeholder="Mô tả vấn đề để chúng tôi có thể sửa nhanh hơn"
              className={`${inputClass} resize-y`}
            />
          </label>

          <FormMessage error={state && !state.ok ? state.error : undefined} />
          <SubmitButton pendingLabel="Đang gửi…" className="w-full">
            Gửi báo cáo
          </SubmitButton>
        </form>
      </dialog>
    </>
  );
}
