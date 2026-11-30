'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { CourseFeedbackPopup } from './course-feedback-popup';
import {
  clearPendingIncompleteFeedback,
  readPendingIncompleteFeedback,
  type PendingFeedback,
} from './pending-feedback';

/**
 * Đặt ở layout: rời khỏi trình đọc phần học mà còn lời hỏi "điều gì khiến bạn
 * khó tiếp tục?" đang chờ thì hiện nó — như app: `lesson_exit_flow` ghi lời
 * hỏi, màn lộ trình hiện nó một giây sau khi quay về.
 */
export function IncompleteFeedbackHost() {
  const pathname = usePathname();
  const [pending, setPending] = useState<PendingFeedback | null>(null);

  useEffect(() => {
    if (pathname.startsWith('/phan/')) return;
    const found = readPendingIncompleteFeedback();
    if (!found) return;
    clearPendingIncompleteFeedback();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage chỉ đọc được sau khi gắn
    setPending(found);
  }, [pathname]);

  if (!pending) return null;
  return (
    <CourseFeedbackPopup
      key={`${pending.lessonId}-${pending.keypointId}`}
      type="incomplete"
      courseId={pending.courseId}
      lessonId={pending.lessonId}
      keypointId={pending.keypointId}
    />
  );
}
