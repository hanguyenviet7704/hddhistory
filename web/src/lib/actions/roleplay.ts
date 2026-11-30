'use server';

/**
 * Nhập vai: nhận xét AI (`/feedback-roleplay`) theo điểm từng keypoint, và
 * ghi hoàn thành như `RoleplayPointCubit.finishRoleplayLesson` của app.
 */
import { refresh } from 'next/cache';

import { attempt, type ActionResult } from '../action-result';
import { AiServiceError, feedbackRoleplay } from '../ai-service';
import { request } from '../api';
import { getLesson } from '../content';
import { getSessionUser } from '../session';
import { requireVerifiedUser } from '../session-guard';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export interface KeypointPoint {
  keypointId: string;
  title: string;
  description: string;
  /** 0–100. */
  point: number;
}

const clamp = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

export async function getRoleplayFeedback(
  points: KeypointPoint[],
): Promise<ActionResult<{ text: string }>> {
  if (!(await requireVerifiedUser()))
    return { ok: false, error: 'Phiên đăng nhập đã hết. Đăng nhập lại.' };
  const theory: Record<string, string> = {};
  const keypointScore: Record<string, number> = {};
  for (const p of (points ?? []).slice(0, 50)) {
    const title = String(p?.title ?? '').slice(0, 300);
    if (!title) continue;
    theory[title] = String(p.description ?? '').slice(0, 2000);
    keypointScore[title] = clamp(p.point);
  }
  try {
    const result = await feedbackRoleplay({
      theory,
      keypoint_score: keypointScore,
      language_feedback: 'vi',
    });
    return { ok: true, data: { text: String(result.feedback_text ?? '') } };
  } catch (error) {
    if (error instanceof AiServiceError)
      return { ok: false, error: 'Chưa có nhận xét lúc này. Thử lại sau.' };
    throw error;
  }
}

export async function finishRoleplay(input: {
  lessonId: string;
  points: KeypointPoint[];
  review: string;
}): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết. Đăng nhập lại.' };
  if (!ID.test(input?.lessonId ?? ''))
    return { ok: false, error: 'Không rõ bài học của tình huống này nên chưa lưu được.' };
  const points = (input.points ?? []).filter((p) => ID.test(p?.keypointId ?? '')).slice(0, 50);
  const result = await attempt(async () => {
    const lesson = await getLesson(input.lessonId);
    if (!lesson.courseId) throw new Error('Bài học này không thuộc khoá học nào.');
    if (points.length) {
      await request('/api/v1/courses-user-progress/keypoints', {
        method: 'PUT',
        body: {
          userId: user.id,
          courseId: lesson.courseId,
          lessonId: input.lessonId,
          keypoints: points.map((p) => ({
            keypointId: p.keypointId,
            averageScore: clamp(p.point),
            passed: true,
            reviews: '',
          })),
        },
      });
    }
    const avg = points.length
      ? points.reduce((s, p) => s + clamp(p.point), 0) / points.length
      : 0;
    await request(`/api/v1/courses-user-progress/lesson/${encodeURIComponent(input.lessonId)}`, {
      method: 'PUT',
      body: {
        userId: user.id,
        courseId: lesson.courseId,
        averageScore: Math.round(avg),
        passed: true,
        reviews: String(input.review ?? '').slice(0, 8000),
      },
    });
    await request('/api/v1/courses-user-progress/streak/check-in', { method: 'POST' }).catch(
      () => null,
    );
  });
  if (!result.ok) return result;
  refresh();
  return { ok: true, data: undefined };
}
