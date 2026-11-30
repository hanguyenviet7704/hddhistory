import { redirect } from 'next/navigation';

import { clearSession, getSessionUser } from '@/lib/session';

/**
 * Xoá phiên rồi đưa về trang đăng nhập — hoặc về màn làm quen nếu phiên vừa
 * xoá là của khách (khách chưa có tài khoản nào để đăng nhập lại).
 *
 * Là route handler chứ không phải server component: Next chỉ cho ghi/xoá cookie
 * trong server action và route handler. Layout phát hiện token hỏng thì
 * chuyển hướng tới đây, vì bản thân nó không xoá cookie được.
 */
export async function GET() {
  const wasGuest = !!(await getSessionUser())?.anonymous;
  await clearSession();
  redirect(wasGuest ? '/bat-dau' : '/dang-nhap');
}
