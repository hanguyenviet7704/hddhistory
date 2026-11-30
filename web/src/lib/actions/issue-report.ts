'use server';

import { attempt, type ActionResult } from '@/lib/action-result';
import { request } from '@/lib/api';

/** Lý do báo lỗi — đúng enum `IssueReportReason` của API. */
const REASONS = [
  'INACCURATE_CONTENT',
  'DIFFERENT_FROM_PREVIEW',
  'CONFUSING_EXPLANATION',
  'TRANSLATION_ERROR',
  'HARD_TO_READ',
] as const;

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

/**
 * "Báo cáo vấn đề" của trình đọc (report_issue_sheet của app) →
 * `POST /courses-reports`. Bài học là bắt buộc; khoá và keypoint kèm theo
 * nếu có. Lý do lạ bị lọc bỏ thay vì để API trả 400 khó hiểu.
 */
export async function submitIssueReport(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const lessonId = formData.get('lessonId');
  const courseId = formData.get('courseId');
  const keypointId = formData.get('keypointId');
  const reasons = formData
    .getAll('reasons')
    .filter((r): r is (typeof REASONS)[number] =>
      (REASONS as readonly unknown[]).includes(r),
    );
  const comment = String(formData.get('comment') ?? '').trim().slice(0, 2000);

  if (!isId(lessonId)) {
    return { ok: false, error: 'Thiếu thông tin bài học để gửi báo cáo.' };
  }
  if (reasons.length === 0) {
    return { ok: false, error: 'Chọn ít nhất một lý do.' };
  }

  return attempt(async () => {
    await request('/api/v1/courses-reports', {
      method: 'POST',
      body: {
        lessonId,
        ...(isId(courseId) ? { courseId } : {}),
        ...(isId(keypointId) ? { keypointId } : {}),
        reasons,
        ...(comment ? { comment } : {}),
      },
    });
    return undefined;
  });
}
