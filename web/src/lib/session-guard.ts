/**
 * Chặn cửa các lời gọi dịch vụ AI (tốn tiền, không có kiểm tra phía API).
 *
 * Cookie `hdd_user` chỉ là JSON người dùng sửa được — không chứng minh gì.
 * Ở đây đòi có access token VÀ API chấp nhận nó (`/users/me`), rồi lấy người
 * dùng từ câu trả lời của API chứ không từ cookie.
 */
import 'server-only';

import { request } from './api';
import { getAccessToken } from './session';

export interface VerifiedUser {
  id: string;
  name: string;
  anonymous: boolean;
}

export async function requireVerifiedUser(): Promise<VerifiedUser | null> {
  if (!(await getAccessToken())) return null;
  try {
    const me = await request<{ _id?: string; name?: string; anonymous?: boolean }>(
      '/api/v1/users/me',
      { revalidate: 0 },
    );
    if (!me?._id) return null;
    return { id: me._id, name: me.name ?? '', anonymous: !!me.anonymous };
  } catch {
    return null;
  }
}

/**
 * Host CDN mà `POST /api/v1/cloudflares/upload` trả về (`CLOUDFLARE_R2_CDN`
 * của API; bản triển khai đặt `UPLOAD_CDN_HOSTS`, phân cách bằng dấu phẩy). Dịch vụ AI tự tải `audio_url`, nên chỉ nhận URL trên CDN này —
 * không thì web thành công cụ bắt máy chủ AI gọi địa chỉ bất kỳ (SSRF).
 */
const UPLOAD_HOSTS = (
  process.env.UPLOAD_CDN_HOSTS ?? 'cdn-dev.meup.training'
)
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

export function isUploadUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && UPLOAD_HOSTS.includes(url.host.toLowerCase());
  } catch {
    return false;
  }
}
