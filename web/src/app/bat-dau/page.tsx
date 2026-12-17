import { redirect } from 'next/navigation';

import { AuthShell } from '@/components/account/auth-shell';
import { OnboardingFlow } from '@/components/onboarding/onboarding-flow';
import { request } from '@/lib/api';
import type { OnboardingConfig, Taxonomy } from '@/lib/onboarding';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Bắt đầu — HDDhistory' };

/**
 * Màn làm quen lần đầu — nơi người chưa có phiên được đưa tới thay vì trang
 * đăng nhập, như app mở `onboard-v2` cho máy mới cài.
 *
 * Phiên KHÁCH vẫn được ở lại đây: bước đầu của chính màn này tạo phiên khách
 * (cookie đổi → trang dựng lại), đá về `/` lúc đó là cắt ngang câu hỏi.
 */
export default async function OnboardingPage() {
  const session = await getSessionUser();
  if (session && !session.anonymous) redirect('/');

  // Hai endpoint này công khai. Hỏng thì vẫn hỏi được tên/tuổi và vào học —
  // câu hỏi lĩnh vực tự ẩn khi không có lựa chọn nào.
  const [config, taxonomy] = await Promise.all([
    request<OnboardingConfig>('/api/v1/onboarding-config', {
      anonymous: true,
      revalidate: 300,
    }).catch(() => null),
    request<Taxonomy>('/api/v1/onboarding-taxonomy', {
      anonymous: true,
      revalidate: 300,
    }).catch(() => null),
  ]);

  return (
    <AuthShell subtitle="Bài học nhỏ. Tiến bộ lớn.">
      <OnboardingFlow
        config={config}
        taxonomy={taxonomy ?? { branches: [], packages: [] }}
        initialName={session?.name ?? ''}
      />
    </AuthShell>
  );
}
