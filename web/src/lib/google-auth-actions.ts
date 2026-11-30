'use server';

import { cookies } from 'next/headers';

import type { ActionResult } from './action-result';
import { API_BASE_URL } from './api-base';
import { getSessionUser, saveSession } from './session';
import { requireVerifiedUser } from './session-guard';
import { DEVICE_COOKIE, WEB_DEVICE } from './session-cookies';

const BASE_URL = API_BASE_URL;

interface ProviderLoginResponse {
  token: { accessToken: string; refreshToken: string };
  user: { _id: string; name?: string; email?: string };
}

/**
 * Đổi Firebase ID token (Google) lấy phiên HDDhistory, như app.
 *
 * `POST /users/login/provider` đọc token ở header `Authorization` (xem
 * `FirebaseAuthGuard`), không phải ở body — nên không đi qua `request()`, vốn
 * tự gắn token phiên vào header đó. Đang là khách thì gửi `anonymousUserId`
 * để API nâng cấp đúng khách đó tại chỗ và giữ tiến độ.
 *
 * Id khách lấy từ `/users/me` bằng access token hiện tại — KHÔNG từ cookie
 * `hdd_user` (sửa được) — và chỉ khi API nói người đó là khách. (API vẫn nhận
 * `anonymousUserId` bất kỳ mà không đối chiếu; lỗ đó nằm phía API.)
 */
export async function loginWithGoogle(
  idToken: string,
): Promise<ActionResult<undefined>> {
  if (!idToken) return { ok: false, error: 'Không nhận được thông tin từ Google.' };

  const current = await getSessionUser();
  const verified = current?.anonymous ? await requireVerifiedUser() : null;
  const guestId = verified?.anonymous ? verified.id : null;
  const deviceId =
    (guestId ? current?.deviceId : undefined) ??
    (await cookies()).get(DEVICE_COOKIE)?.value ??
    WEB_DEVICE.deviceId;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/v1/users/login/provider`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        lang: 'vi',
        'x-timezone-offset': '420',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        provider: 'google.com',
        device: { deviceId, deviceName: WEB_DEVICE.deviceName },
        ...(guestId ? { anonymousUserId: guestId } : {}),
      }),
    });
  } catch {
    return { ok: false, error: 'Không kết nối được máy chủ. Thử lại sau.' };
  }

  let parsed: { data?: ProviderLoginResponse; message?: unknown } | null = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed?.data?.token) {
    if (res.status === 401) {
      return { ok: false, error: 'Google không xác nhận được tài khoản. Thử lại.' };
    }
    if (res.status >= 500) {
      return { ok: false, error: 'Máy chủ đang gặp sự cố. Thử lại sau.' };
    }
    const message = Array.isArray(parsed?.message)
      ? parsed.message.join(', ')
      : parsed?.message;
    return {
      ok: false,
      error: message ? String(message) : 'Đăng nhập bằng Google không thành công.',
    };
  }

  const { token, user } = parsed.data;
  await saveSession(token.accessToken, token.refreshToken, {
    id: user._id,
    name: user.name ?? '',
    email: user.email ?? '',
    deviceId,
  });
  return { ok: true, data: undefined };
}
