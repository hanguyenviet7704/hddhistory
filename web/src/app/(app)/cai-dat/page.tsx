import Link from 'next/link';

import { DeleteAccount } from '@/components/account/delete-account';
import { linkButton, rowCard } from '@/components/account/link-classes';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { LogoutButton } from '@/components/logout-button';
import { PageHeader } from '@/components/page-header';
import { SectionHeader } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { SUPPORT_FANPAGE_URL, TERMS_URL } from '@/lib/account';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Cài đặt — HDDhistory' };

export default async function SettingsPage() {
  const session = await getSessionUser();
  const guest = !session || session.anonymous;

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader eyebrow="Tài khoản" title="Cài đặt" />

      <div className="mx-auto max-w-xl">
        <aside className="min-w-0">
          <SectionHeader title="Tài khoản" />
          {guest ? (
            <div className="space-y-3 rounded-2xl border border-hairline bg-surface p-4">
              <p className="text-sm text-ink-muted">
                Bạn đang học không cần tài khoản. Đăng nhập bằng Google để giữ
                tiến độ trên mọi thiết bị; đăng nhập bằng email sẽ mở một tài
                khoản riêng, tiến độ hiện tại không chuyển sang.
              </p>
              <GoogleSignInButton next="/cai-dat" />
              <Link href="/dang-nhap" className={`${linkButton.secondary} w-full`}>
                Đăng nhập bằng email
              </Link>
            </div>
          ) : (
            <div className="rounded-2xl border border-hairline bg-surface p-4">
              <p className="truncate font-semibold text-ink">
                {session.name || 'Người học'}
              </p>
              {session.email ? (
                <p className="truncate text-sm text-ink-muted">{session.email}</p>
              ) : null}
              <div className="mt-3">
                <LogoutButton />
              </div>
            </div>
          )}

          <SectionHeader title="Hỗ trợ" />
          <div className="space-y-2">
            <a
              href={SUPPORT_FANPAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={rowCard}
            >
              <span className="flex-1 font-semibold text-ink">Liên hệ Fanpage</span>
              <span aria-hidden>→</span>
            </a>
            <a
              href={TERMS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={rowCard}
            >
              <span className="flex-1 font-semibold text-ink">
                Điều khoản &amp; Điều kiện
              </span>
              <span aria-hidden>→</span>
            </a>
          </div>

          {!guest ? (
            <div className="mt-8">
              <DeleteAccount />
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
