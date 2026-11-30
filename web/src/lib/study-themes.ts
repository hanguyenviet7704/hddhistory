/**
 * Hình nền học tập (study themes) — danh mục từ `GET /study-themes`, lựa chọn
 * lưu ở trình duyệt.
 *
 * App lưu lựa chọn tại máy (HydratedCubit `StudyThemeCubit`), không gửi lên
 * API. Web làm tương tự bằng cookie `hdd_theme`, giữ nguyên preset đã chọn
 * (không chỉ khoá) để vẽ được nền ngay cả khi danh mục chưa tải lại — đúng như
 * app lưu cả preset trong `toJson`.
 */
import 'server-only';

import { cookies } from 'next/headers';

import { request } from './api';

export const THEME_COOKIE = 'hdd_theme';
export const THEME_MAX_AGE = 60 * 60 * 24 * 365;

export interface StudyTheme {
  key: string;
  mode: 'default' | 'color' | 'image' | 'video' | string;
  category: string;
  name: string;
  gradient: string[];
  imageUrl?: string | null;
  videoUrl?: string | null;
  thumbUrl?: string | null;
  isDark: boolean;
  order?: number;
}

/** Phần của preset được lưu trong cookie. */
export interface ChosenStudyTheme {
  key: string;
  name: string;
  /** Ảnh nền; theme video dùng ảnh thumb (web không tự phát video). */
  image: string | null;
  gradient: string[];
  isDark: boolean;
}

export const getStudyThemes = () =>
  request<StudyTheme[]>('/api/v1/study-themes', { revalidate: 300 });

export function toChosen(theme: StudyTheme): ChosenStudyTheme {
  return {
    key: theme.key,
    name: theme.name,
    image: theme.imageUrl || theme.thumbUrl || null,
    gradient: theme.gradient ?? [],
    isDark: theme.isDark,
  };
}

/** Preset đang chọn, hoặc null nếu chưa chọn / chọn "Default". */
export async function getChosenStudyTheme(): Promise<ChosenStudyTheme | null> {
  const raw = (await cookies()).get(THEME_COOKIE)?.value;
  if (!raw) return null;
  try {
    const theme = JSON.parse(raw) as ChosenStudyTheme;
    return theme.key && theme.key !== 'default' ? theme : null;
  } catch {
    return null;
  }
}

/**
 * Giá trị CSS `background` cho một preset (ảnh hoặc dải màu), hoặc null khi
 * preset không có gì để vẽ. Dùng cho nền khối hero trang chủ/thời kỳ.
 */
export function studyThemeBackground(
  theme: Pick<ChosenStudyTheme, 'image' | 'gradient'> | null,
): string | null {
  if (!theme) return null;
  if (theme.image) return `center / cover no-repeat url("${theme.image}")`;
  const [from, to] = theme.gradient;
  if (from) return `linear-gradient(135deg, ${from}, ${to ?? from})`;
  return null;
}

/** Danh mục gọn cho `StudyThemePicker` (nền tính sẵn ở máy chủ). */
export function toThemeOptions(themes: StudyTheme[]) {
  return [...themes]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((theme) => ({
      key: theme.key,
      name: theme.name,
      category: theme.category,
      background: studyThemeBackground(toChosen(theme)),
    }));
}
