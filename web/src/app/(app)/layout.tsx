import Link from 'next/link';
import { redirect } from 'next/navigation';

import { CoachLauncher } from '@/components/coach/coach-launcher';
import { IncompleteFeedbackHost } from '@/components/feedback/feedback-prompt';
import { TopBar } from '@/components/shell/top-bar';
import { ApiError, request } from '@/lib/api';
import { getCoachStatus } from '@/lib/actions/coach';
import { getSessionUser } from '@/lib/session';

interface Me {
  _id?: string;
  name?: string;
  email?: string;
}

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Chặn ở layout chứ không ở proxy/middleware: mọi trang trong nhóm này đều
  // là server component và đều cần người dùng, nên chặn một chỗ là đủ.
  // Người chưa có phiên đi qua màn làm quen — nó tự mở phiên khách — như app
  // mở `onboard-v2` cho máy mới, chứ không bắt đăng nhập trước.
  const session = await getSessionUser();
  if (!session) redirect('/bat-dau');

  // Hỏi API xem token còn dùng được không, MỘT lần cho cả trang.
  //
  // Không thừa: cookie còn không có nghĩa là token còn giá trị — đổi máy chủ
  // API, đăng xuất từ thiết bị khác, hay token hết hạn đều làm mọi lời gọi
  // phía dưới trả 401, và từng trang sẽ hiện "không tải được nội dung" thay
  // vì đưa người dùng về đăng nhập. Đây là chỗ duy nhất biết phân biệt hai
  // chuyện đó.
  let me: Me | null = null;
  try {
    me = await request<Me>('/api/v1/users/me', { revalidate: 0 });
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      redirect('/dang-xuat');
    }
    // Lỗi mạng hay 5xx thì vẫn dựng khung bằng tên trong cookie: mất API
    // không phải là lý do đá người dùng ra khỏi phiên đăng nhập.
  }

  // Khách chưa đặt tên mang tên mặc định "Guest" của API — đừng hiện chữ đó.
  const name = (me?.name !== 'Guest' && me?.name) || session.name;

  // Coach tắt (admin) thì ẩn nút nổi; hỏi không được thì vẫn hiện.
  const coachEnabled = await getCoachStatus();

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar name={name || ''} />

      {session.anonymous ? (
        // Phiên khách: tiến độ gắn với trình duyệt này. Đăng nhập bằng Google
        // (gửi `anonymousUserId`) nâng cấp đúng khách này nên giữ được tiến độ.
        <div className="border-b border-hairline bg-brand-50">
          <p className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-2 px-4 py-2 text-sm text-brand-900 md:px-8">
            <span>Bạn đang học với tư cách khách.</span>
            <Link
              href="/dang-nhap"
              className="font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              Đăng nhập bằng Google để giữ tiến độ
            </Link>
            <span className="text-brand-900/70">
              (đăng nhập email sẽ là tài khoản riêng)
            </span>
          </p>
        </div>
      ) : null}

      <main className="w-full flex-1 pb-16">{children}</main>

      <IncompleteFeedbackHost />

      <CoachLauncher enabled={coachEnabled} />
    </div>
  );
}
