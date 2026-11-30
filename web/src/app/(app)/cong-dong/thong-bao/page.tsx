import Link from 'next/link';
import { PAGE } from '@/components/ui-classes';

import { NotificationList } from '@/components/community/notification-list';
import { Notice } from '@/components/section';
import { describeError } from '@/lib/action-result';
import { getNotifications } from '@/lib/community';

export default async function CommunityNotificationsPage() {
  const page = await getNotifications(1, 20).catch((error: unknown) =>
    error instanceof Error ? error : new Error(String(error))
  );

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <div className="mx-auto max-w-3xl">
        <Link
          href="/cong-dong"
          className="text-xs font-semibold tracking-wide text-brand-700 uppercase hover:underline"
        >
          ← Cộng đồng
        </Link>
        <h1 className="mt-1 mb-4 text-2xl font-bold tracking-tight text-brand-900 md:text-3xl">
          Thông báo
        </h1>
        {page instanceof Error ? (
          <Notice>Không tải được thông báo. {describeError(page)}</Notice>
        ) : (
          <NotificationList initial={page} />
        )}
      </div>
    </div>
  );
}
