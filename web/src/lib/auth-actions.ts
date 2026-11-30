'use server';

import { randomUUID } from 'node:crypto';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { ApiError, request } from './api';
import {
  clearSession,
  getSessionUser,
  saveSession,
  type SessionUser,
} from './session';
import {
  DEVICE_COOKIE,
  DEVICE_MAX_AGE,
  WEB_DEVICE,
  sessionCookieOptions,
} from './session-cookies';

interface LoginResponse {
  token: { accessToken: string; refreshToken: string };
  user: { _id: string; name?: string; email?: string; anonymous?: boolean };
}

/** Đăng nhập rồi ghi phiên. */
async function signIn(email: string, password: string): Promise<void> {
  const data = await request<LoginResponse>('/api/v1/users/login', {
    method: 'POST',
    anonymous: true,
    body: { email, password, device: WEB_DEVICE },
  });
  const user: SessionUser = {
    id: data.user._id,
    name: data.user.name ?? '',
    email: data.user.email ?? email,
  };
  await saveSession(data.token.accessToken, data.token.refreshToken, user);
}

export async function login(
  _prev: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Nhập email và mật khẩu.' };
  }

  try {
    await signIn(email, password);
  } catch (error) {
    if (error instanceof ApiError) {
      // 404 = không có tài khoản, 400/401 = sai mật khẩu. Nói bằng tiếng Việt
      // thay vì ném nguyên thông điệp của API ra cho người dùng đọc.
      if (error.status === 404) return { error: 'Không tìm thấy tài khoản này.' };
      if (error.status === 400 || error.status === 401) {
        return { error: 'Email hoặc mật khẩu không đúng.' };
      }
      return { error: error.message };
    }
    return { error: String(error) };
  }

  redirect('/');
}

/**
 * Mã thiết bị của trình duyệt này cho phiên khách — tạo một lần rồi giữ trong
 * cookie (xem `DEVICE_COOKIE`).
 */
async function browserDeviceId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(DEVICE_COOKIE)?.value;
  if (existing) return existing;
  const id = `web-${randomUUID()}`;
  jar.set(DEVICE_COOKIE, id, { ...sessionCookieOptions, maxAge: DEVICE_MAX_AGE });
  return id;
}

/**
 * Vào học không cần tài khoản: lặng lẽ tạo (hoặc lấy lại) phiên khách, như
 * `loginAnonymousSilently` của app ở màn làm quen.
 *
 * Đã có phiên (khách hay thật) thì không làm gì — gọi lại nhiều lần vô hại.
 * Trả về id người dùng của phiên.
 */
export async function loginAnonymously(name?: string): Promise<string> {
  const current = await getSessionUser();
  if (current) return current.id;

  const deviceId = await browserDeviceId();
  const data = await request<LoginResponse>('/api/v1/users/anonymous', {
    method: 'POST',
    anonymous: true,
    body: {
      device: { deviceId, deviceName: WEB_DEVICE.deviceName },
      language: 'vi',
      ...(name ? { name } : {}),
    },
  });
  await saveSession(data.token.accessToken, data.token.refreshToken, {
    id: data.user._id,
    name: data.user.name && data.user.name !== 'Guest' ? data.user.name : '',
    email: '',
    anonymous: true,
    deviceId,
  });
  return data.user._id;
}

export async function logout(): Promise<void> {
  // Báo API gỡ thiết bị "Web" khỏi tài khoản: AuthGuard kiểm tra thiết bị ở mỗi
  // request, nên token cũ (nếu bị lộ) cũng hết hiệu lực, và chỗ thiết bị được
  // trả lại. Lỗi ở đây không được chặn việc đăng xuất khỏi trình duyệt.
  const user = await getSessionUser();
  const device = user?.deviceId
    ? { deviceId: user.deviceId, deviceName: WEB_DEVICE.deviceName }
    : WEB_DEVICE;
  await request('/api/v1/users/logout', {
    method: 'POST',
    body: { device },
  }).catch(() => undefined);
  await clearSession();
  redirect('/dang-nhap');
}
