'use server';

/**
 * Ghi của bài học video: thêm/sửa/xoá ghi chú theo mốc giây và đánh dấu
 * hoàn thành bài. Người học luôn là người trong cookie phiên; khoá học của
 * bài lấy lại từ API chứ không tin client.
 */
import { refresh } from 'next/cache';

import { attempt, type ActionResult } from '../action-result';
import { request } from '../api';
import { getLesson } from '../content';
import { getSessionUser } from '../session';
import type { VideoNote } from '../video-lesson';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function cleanSecond(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
}

export async function createVideoNote(input: {
  courseId: string;
  nodeId: string;
  lessonId: string;
  content: string;
  atSecond?: number;
}): Promise<ActionResult<VideoNote>> {
  if (![input.courseId, input.nodeId, input.lessonId].every((v) => ID.test(v)))
    return { ok: false, error: 'Bài học không hợp lệ.' };
  if (!input.content?.trim())
    return { ok: false, error: 'Ghi chú đang trống.' };
  return attempt(() =>
    request<VideoNote>('/api/v1/courses-user-video-lesson-activity', {
      method: 'POST',
      body: {
        courseId: input.courseId,
        nodeId: input.nodeId,
        lessonId: input.lessonId,
        content: input.content,
        atSecond: cleanSecond(input.atSecond),
      },
    }),
  );
}

export async function updateVideoNote(
  id: string,
  content: string,
): Promise<ActionResult<VideoNote>> {
  if (!ID.test(id)) return { ok: false, error: 'Ghi chú không hợp lệ.' };
  if (!content?.trim()) return { ok: false, error: 'Ghi chú đang trống.' };
  return attempt(() =>
    request<VideoNote>(
      `/api/v1/courses-user-video-lesson-activity/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { content } },
    ),
  );
}

export async function deleteVideoNote(id: string): Promise<ActionResult> {
  if (!ID.test(id)) return { ok: false, error: 'Ghi chú không hợp lệ.' };
  const result = await attempt(() =>
    request(
      `/api/v1/courses-user-video-lesson-activity/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  );
  return result.ok ? { ok: true, data: undefined } : result;
}

/** Như app: PUT tiến độ bài với `passed: true`, điểm 0. */
export async function completeVideoLesson(
  lessonId: string,
): Promise<ActionResult> {
  if (!ID.test(lessonId)) return { ok: false, error: 'Bài học không hợp lệ.' };
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết. Đăng nhập lại.' };
  const result = await attempt(async () => {
    const lesson = (await getLesson(lessonId)) as { courseId?: string };
    await request(
      `/api/v1/courses-user-progress/lesson/${encodeURIComponent(lessonId)}`,
      {
        method: 'PUT',
        body: {
          userId: user.id,
          courseId: lesson.courseId,
          averageScore: 0,
          passed: true,
          reviews: '',
        },
      },
    );
    await request('/api/v1/courses-user-progress/streak/check-in', {
      method: 'POST',
    }).catch(() => null);
  });
  if (!result.ok) return result;
  refresh();
  return { ok: true, data: undefined };
}
