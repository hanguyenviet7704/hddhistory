import Link from 'next/link';
import { redirect } from 'next/navigation';

import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { AuthShell } from '@/components/account/auth-shell';
import { linkButton } from '@/components/account/link-classes';
import { GuestProgressNote } from '@/components/login-form';
import { APP_DOWNLOAD_URL } from '@/lib/account';
import { getSessionUser } from '@/lib/session';

/**
 * Chưa mở đăng ký bằng email trên web.
 *
 * `POST /users/register` gán cùng một mật khẩu cố định cho MỌI tài khoản, và API
 * chưa có đường nào để đổi nó. Mở form đăng ký ở đây là tạo ra những tài khoản
 * mà ai biết email cũng đăng nhập được. App tạo tài khoản bằng Apple/Google,
 * nên chỉ người dùng tới đó cho tới khi API cho tự đặt mật khẩu.
 */
export default async function RegisterPage() {
  // Khách (phiên ẩn danh) vẫn vào được để đăng nhập/giữ tiến độ.
  const session = await getSessionUser();
  if (session && !session.anonymous) redirect('/');

  return (
    <AuthShell subtitle="Tạo tài khoản">
      {session?.anonymous ? <GuestProgressNote /> : null}
      <GoogleSignInButton label="Đăng ký với Google" />
      <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-hairline" />
        hoặc
        <span className="h-px flex-1 bg-hairline" />
      </div>
      <div className="rounded-xl border border-hairline bg-surface p-4 text-sm text-ink-muted">
        <p className="font-semibold text-ink">Đăng ký bằng email</p>
        <p className="mt-2">
          Web sẽ mở đăng ký bằng email khi máy chủ hỗ trợ tự đặt mật khẩu. Hiện
          bạn có thể dùng Google ở trên, hoặc Apple trên ứng dụng di động.
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <a
          href={APP_DOWNLOAD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={linkButton.primary}
        >
          Tải ứng dụng
        </a>
        <Link href="/dang-nhap" className={linkButton.ghost}>
          Quay lại đăng nhập
        </Link>
      </div>
    </AuthShell>
  );
}
