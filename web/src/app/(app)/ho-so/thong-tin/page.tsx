import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { PAGE } from '@/components/ui-classes';

import { AvatarEditor } from '@/components/account/avatar-editor';
import { NameForm } from '@/components/account/name-form';
import { Notice } from '@/components/section';
import { getMe } from '@/lib/account';
import { getSessionUser } from '@/lib/session';

/**
 * Sửa hồ sơ — đúng phạm vi màn `ProfileInfoRoute` của app: tên và ảnh đại
 * diện. Tuổi/giới tính có trong API nhưng app chỉ hỏi lúc onboarding, không cho
 * sửa ở đây, nên web cũng không.
 */
export default async function ProfileInfoPage() {
  const [session, me] = await Promise.all([
    getSessionUser(),
    getMe().catch(() => null),
  ]);

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow={
          <Link href="/ho-so" className="hover:underline">
            ← Hồ sơ
          </Link>
        }
        title="Thông tin cá nhân"
      />

      {me === null ? (
        <div className="mt-6">
          <Notice>Không tải được hồ sơ. Tải lại trang để thử lại.</Notice>
        </div>
      ) : (
        <div className="mt-6 max-w-2xl space-y-6 rounded-2xl border border-hairline bg-surface p-4">
          <AvatarEditor avatar={me.avatar} name={me.name || session?.name} />
          <NameForm
            name={me.name || session?.name || ''}
            email={me.email || session?.email || ''}
          />
        </div>
      )}
    </div>
  );
}
