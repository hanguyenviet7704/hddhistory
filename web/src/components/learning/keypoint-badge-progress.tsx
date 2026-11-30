import { text, type BadgeProgress } from '@/lib/content';

/**
 * Huy hiệu của cấp độ đang học, ngay trên màn hoàn thành keypoint — giống
 * `KeypointCompleteProgressCard` của app: ảnh huy hiệu, tên, thanh tiến độ và
 * "Đã hoàn thành N%". Xong cả cấp thì huy hiệu sáng lên.
 */
export function KeypointBadgeProgress({ badge }: { badge: BadgeProgress }) {
  const total = badge.totalKeypoints ?? 0;
  const done = Math.min(badge.completedKeypoints ?? 0, total);
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const complete = badge.isCompleted || (total > 0 && done >= total);
  const image = complete
    ? badge.lightBadge || badge.darkBadge
    : badge.darkBadge || badge.lightBadge;

  return (
    <div className="mx-auto mt-6 flex max-w-md items-center gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-left">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh huy hiệu từ CDN của API
        <img
          src={image}
          alt=""
          className={`size-14 shrink-0 object-contain ${complete ? '' : 'opacity-60 grayscale'}`}
        />
      ) : (
        <span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-100 text-2xl"
        >
          🏅
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-brand-900">
          {text(badge.titleBadge) || 'Huy hiệu cấp độ'}
        </p>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          {complete ? 'Đã mở khoá huy hiệu!' : `Đã hoàn thành ${percent}%`}
          {total > 0 ? ` · ${done}/${total} phần` : ''}
        </p>
      </div>
    </div>
  );
}
