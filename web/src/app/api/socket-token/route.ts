import { getAccessToken } from '@/lib/session';

/**
 * Access token cho đúng một việc: mở socket của API (luyện nói).
 *
 * Socket của API chỉ đọc token ở header `Authorization` lúc bắt tay, và trình
 * duyệt chỉ gửi được header đó qua polling của socket.io — nên client phải
 * cầm token. Phiên vẫn ở cookie httpOnly; client xin token ngay trước MỖI lần
 * (kết nối lại) và chỉ giữ trong bộ nhớ, để không bao giờ dùng lại một token
 * đã hết hạn (proxy làm mới cookie trước khi route này chạy).
 */
export async function GET() {
  const token = await getAccessToken();
  const headers = { 'Cache-Control': 'no-store' };
  if (!token) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  return Response.json({ token }, { headers });
}
