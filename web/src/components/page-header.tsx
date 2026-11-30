import type { ReactNode } from 'react';

/**
 * Đầu trang dùng chung của web mới: dòng nhỏ phía trên (eyebrow), tiêu đề,
 * mô tả và các nút thao tác. Màn rộng: nút nằm bên phải; màn hẹp: xuống dòng.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 border-b border-hairline pb-5 md:flex-row md:items-end md:justify-between md:gap-6">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="mt-1 text-2xl font-bold tracking-tight break-words text-brand-900 md:text-3xl">
          {title}
        </h1>
        {description ? (
          <div className="mt-1.5 max-w-3xl text-sm text-ink-muted md:text-base">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
