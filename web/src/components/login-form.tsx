'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { SubmitButton, inputClass } from '@/components/ui';
import { login } from '@/lib/auth-actions';

export function LoginForm({
  defaultEmail = '',
  guest = false,
}: {
  defaultEmail?: string;
  /** Phiên hiện tại là khách: nói rõ cách nào giữ được tiến độ. */
  guest?: boolean;
}) {
  const [state, formAction] = useActionState(login, null);

  return (
    <div>
      {guest ? <GuestProgressNote /> : null}
      <GoogleSignInButton />
      <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-hairline" />
        hoặc dùng email
        <span className="h-px flex-1 bg-hairline" />
      </div>
      <form action={formAction} className="space-y-3">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm text-ink-muted">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={defaultEmail}
            required
            className={inputClass}
          />
        </div>
        <div>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="block text-sm text-ink-muted">
              Mật khẩu
            </label>
            <Link
              href="/quen-mat-khau"
              className="text-sm font-semibold text-brand-700 hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
        </div>

        {state?.error ? (
          <p role="alert" className="text-sm font-medium text-red-700">
            {state.error}
          </p>
        ) : null}

        <SubmitButton pendingLabel="Đang đăng nhập…" className="w-full py-3">
          Đăng nhập
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-ink-muted">
        Thành viên mới?{' '}
        <Link
          href="/dang-ky"
          className="font-semibold text-brand-700 hover:underline"
        >
          Tạo tài khoản
        </Link>
      </p>
    </div>
  );
}

/**
 * Chỉ đăng nhập Google mới nâng cấp đúng khách hiện tại (gửi
 * `anonymousUserId`); đăng nhập email vào một tài khoản khác hẳn.
 */
export function GuestProgressNote() {
  return (
    <p className="mb-4 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
      Đăng nhập bằng <strong>Google</strong> để giữ tiến độ bạn đang học. Đăng
      nhập bằng email sẽ mở một tài khoản riêng, tiến độ khi học với tư cách
      khách không chuyển sang.
    </p>
  );
}
