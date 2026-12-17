/**
 * Tiến độ học: chuỗi ngày, thành tích.
 *
 * Hình dạng dữ liệu ở đây được dò TRỰC TIẾP trên API local đang chạy, không
 * phải suy từ tên endpoint.
 */
import 'server-only';

import { request } from './api';
import type { MultiLang } from './content';

/**
 * Lệch múi giờ của người học, phút về phía đông UTC (+420 = Hà Nội).
 *
 * API cắt "ngày học" và "tuần" theo con số này; thiếu thì nó dùng UTC và một
 * buổi học lúc 6 giờ sáng bị tính vào hôm trước. App gửi múi giờ của máy; máy
 * chủ web không biết múi giờ trình duyệt, và web chỉ có tiếng Việt, nên cố định
 * giờ Việt Nam.
 */
export const TZ_OFFSET = 420;

/** Ngày hôm nay theo giờ Việt Nam, dạng `YYYY-MM-DD`. */
export function localToday(): string {
  return new Date(Date.now() + TZ_OFFSET * 60_000).toISOString().slice(0, 10);
}

export interface Streak {
  weekStartDate: string;
  /** Bảy ô thứ Hai → Chủ nhật của tuần hiện tại. */
  weekStudy: boolean[];
  /** Giây đã học trong tuần. */
  studyTime: number;
  currentStreak: number;
  bestStreak: number;
}

export interface AchievementCourse {
  courseId?: string;
  courseTitle?: MultiLang;
  titleBadge?: MultiLang;
  lightBadge?: string;
  level?: string;
  totalKeypoints?: number;
  completedKeypoints?: number;
  isCompleted?: boolean;
}

/** Một chủ đề (category) và các khoá trong đó — huy hiệu là theo khoá. */
export interface Achievement {
  categoryId?: string;
  categoryTitle?: MultiLang;
  courses?: AchievementCourse[];
  totalKeypoints?: number;
  completedKeypoints?: number;
}

export const getStreak = () =>
  request<Streak>('/api/v1/courses-user-progress/streak', { revalidate: 0 });

export const getAchievements = () =>
  request<Achievement[]>('/api/v1/courses-user-progress/achievements', {
    revalidate: 0,
  });
