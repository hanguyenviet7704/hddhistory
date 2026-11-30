'use client';

import { useState, useTransition } from 'react';

import { selectStudyTheme } from '@/lib/study-theme-actions';

/** Dạng gọn của preset mà máy chủ truyền xuống (đã tính sẵn nền). */
export interface StudyThemeOption {
  key: string;
  name: string;
  category: string;
  background: string | null;
}

/**
 * Lưới chọn hình nền như sheet "Đổi hình nền" của app. Bấm là lưu ngay;
 * `onSaved` cho phép bước làm quen đi tiếp sau khi chọn.
 */
export function StudyThemePicker({
  themes,
  selectedKey,
  onSaved,
}: {
  themes: StudyThemeOption[];
  selectedKey: string;
  onSaved?: (key: string) => void;
}) {
  const [selected, setSelected] = useState(selectedKey);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!themes.length) {
    return (
      <p className="rounded-xl border border-hairline bg-surface p-4 text-sm text-ink-muted">
        Chưa tải được danh sách hình nền. Thử lại sau.
      </p>
    );
  }

  function choose(key: string) {
    const previous = selected;
    setSelected(key);
    setError(null);
    startTransition(async () => {
      const result = await selectStudyTheme(key);
      if (!result.ok) {
        setSelected(previous);
        setError(result.error);
        return;
      }
      onSaved?.(key);
    });
  }

  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {themes.map((theme) => {
          const active = theme.key === selected;
          return (
            <li key={theme.key}>
              <button
                type="button"
                onClick={() => choose(theme.key)}
                disabled={pending}
                aria-pressed={active}
                className={`group w-full overflow-hidden rounded-xl border-2 bg-surface text-left transition disabled:cursor-wait ${
                  active
                    ? 'border-brand shadow-md'
                    : 'border-hairline hover:border-brand-200'
                }`}
              >
                <span
                  aria-hidden
                  className="block aspect-[4/3] w-full bg-surface-muted"
                  style={
                    theme.background
                      ? { background: theme.background }
                      : {
                          background:
                            'linear-gradient(135deg, var(--color-brand-50), var(--color-brand-100))',
                        }
                  }
                />
                <span className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                    {theme.key === 'default' ? 'Mặc định' : theme.name}
                  </span>
                  {active ? (
                    <span
                      aria-label="Đang dùng"
                      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white"
                    >
                      ✓
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
