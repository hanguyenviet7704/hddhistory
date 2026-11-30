'use client';

import { useEffect } from 'react';

/** Lời hỏi phản hồi "bỏ dở" đang chờ, giữ trong sessionStorage của tab. */
const PENDING_KEY = 'hdd_feedback_incomplete_pending';

export interface PendingFeedback {
  courseId: string;
  lessonId: string;
  keypointId: string;
}

export function readPendingIncompleteFeedback(): PendingFeedback | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingFeedback) : null;
  } catch {
    return null;
  }
}

export function clearPendingIncompleteFeedback() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Không có bộ nhớ trình duyệt: không có gì để xoá.
  }
}

/**
 * Đặt trong trang đọc phần học: phần chưa xong thì ghi lời hỏi đang chờ, xong
 * rồi thì xoá. Rời trang mà chưa hoàn thành → `IncompleteFeedbackHost` hỏi.
 */
export function MarkKeypointInProgress({
  courseId,
  lessonId,
  keypointId,
  done,
}: PendingFeedback & { done: boolean }) {
  useEffect(() => {
    try {
      if (done) sessionStorage.removeItem(PENDING_KEY);
      else
        sessionStorage.setItem(
          PENDING_KEY,
          JSON.stringify({ courseId, lessonId, keypointId }),
        );
    } catch {
      // Không có bộ nhớ trình duyệt: bỏ qua lời hỏi, không ảnh hưởng việc học.
    }
  }, [courseId, lessonId, keypointId, done]);
  return null;
}
