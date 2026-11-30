'use server';

import { attempt, type ActionResult } from './action-result';
import { request } from './api';
import { loginAnonymously } from './auth-actions';
import type { RecommendedCourse } from './onboarding';
import { getSessionUser, updateSessionUser } from './session';

/**
 * Server action của màn làm quen. Mỗi hàm tự bảo đảm có phiên khách trước khi
 * gọi API — như `_ensureAnonymousSession` của app: bước nào tới trước thì bước
 * đó tạo phiên, các bước sau dùng lại.
 */

async function ensureSession(): Promise<string> {
  const user = await getSessionUser();
  return user ? user.id : loginAnonymously();
}

/** Mở phiên khách ngay khi rời màn giới thiệu, chạy nền như app. */
export async function startGuestSession(): Promise<ActionResult> {
  return attempt(async () => {
    await ensureSession();
    return undefined;
  });
}

/** Lưu tên + tuổi lên hồ sơ (`PUT /users/:id`), như `submitAge` của app. */
export async function saveProfile(
  name: string,
  age: string,
): Promise<ActionResult> {
  return attempt(async () => {
    const id = await ensureSession();
    const trimmed = name.trim();
    await request(`/api/v1/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { ...(trimmed ? { name: trimmed } : {}), ...(age ? { age } : {}) },
    });
    if (trimmed) await updateSessionUser({ name: trimmed });
    return undefined;
  });
}

export interface AnswersInput {
  branchCodes: string[];
  packageCodes: string[];
  desireCode: string | null;
  ageKey: string | null;
}

/**
 * Gửi câu trả lời, nhận khoá học gợi ý. Web không có bước nhắc học (không gửi
 * được thông báo đẩy), nên luôn `reminderEnabled: false`.
 */
export async function submitAnswers(
  input: AnswersInput,
): Promise<ActionResult<RecommendedCourse[]>> {
  return attempt(async () => {
    await ensureSession();
    const res = await request<{ recommendations?: RecommendedCourse[] }>(
      '/api/v1/onboarding-answers',
      {
        method: 'POST',
        body: {
          branchCodes: input.branchCodes,
          packageCodes: input.packageCodes,
          desireCode: input.desireCode,
          reminderEnabled: false,
          reminderTime: null,
          ageKey: input.ageKey,
        },
      },
    );
    return res.recommendations ?? [];
  });
}

/**
 * Kết thúc: ghi khoá đã chọn + `completed`, rồi `isOnboarded: true` — cờ này
 * là thứ API dùng để không hỏi lại. Như `markUserOnboarded`, thử lại vài lần
 * nhưng không bao giờ giữ người học lại ở màn này vì lỗi mạng.
 */
export async function finishOnboarding(
  name: string,
  chosenCourseId: string | null,
): Promise<ActionResult> {
  return attempt(async () => {
    const id = await ensureSession();
    const trimmed = name.trim();
    const markOnboarded = async () => {
      for (let i = 0; i < 3; i++) {
        try {
          await request(`/api/v1/users/${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: { ...(trimmed ? { name: trimmed } : {}), isOnboarded: true },
          });
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 400 * (i + 1)));
        }
      }
    };
    await Promise.all([
      request('/api/v1/onboarding-answers', {
        method: 'POST',
        body: { chosenCourseId, completed: true },
      }).catch(() => undefined),
      markOnboarded(),
    ]);
    return undefined;
  });
}
