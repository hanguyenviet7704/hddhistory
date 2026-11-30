'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import type { ActionResult } from './action-result';
import {
  THEME_COOKIE,
  THEME_MAX_AGE,
  getStudyThemes,
  toChosen,
} from './study-themes';

/**
 * Lưu hình nền đã chọn. Chỉ nhận khoá rồi tra lại trong danh mục của API —
 * không tin URL ảnh do client gửi lên.
 */
export async function selectStudyTheme(key: string): Promise<ActionResult> {
  const jar = await cookies();
  if (key === 'default') {
    jar.delete(THEME_COOKIE);
    revalidatePath('/', 'layout');
    return { ok: true, data: undefined };
  }
  const themes = await getStudyThemes().catch(() => null);
  if (!themes) return { ok: false, error: 'Không tải được danh sách hình nền.' };
  const theme = themes.find((t) => t.key === key);
  if (!theme) return { ok: false, error: 'Không tìm thấy hình nền này.' };

  jar.set(THEME_COOKIE, JSON.stringify(toChosen(theme)), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: THEME_MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  });
  revalidatePath('/', 'layout');
  return { ok: true, data: undefined };
}
