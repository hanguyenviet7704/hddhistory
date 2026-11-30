/** Thời kỳ lịch sử phía server: đồ thị tri thức + chủ đề có ảnh bìa. */
import 'server-only';

import { cache } from 'react';

import { ApiError } from './api';
import { getCategories, text, type Category } from './content';
import { linkEras, type Era, type PeriodLike } from './eras-link';
import { getOverview } from './knowledge-graph';

export type { Era } from './eras-link';

/** Đồ thị hỏng: dựng thời kỳ từ chủ đề — mô tả chủ đề là "start – end". */
function periodsFromCategories(categories: Category[]): PeriodLike[] {
  return [...categories]
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((category, position) => {
      const fromImage = category.image?.match(/\/(p\d+_[a-z0-9_]+)\./)?.[1];
      const [start = '', end = ''] = text(category.description)
        .split(/\s+[–-]\s+/)
        .map((part) => part.trim());
      return {
        id: fromImage ?? `p${String(position + 1).padStart(2, '0')}_${category._id}`,
        name: text(category.title) || 'Thời kỳ',
        start,
        end,
        entityCount: 0,
      };
    });
}

export const getEras = cache(async (): Promise<Era[]> => {
  const [overview, categories] = await Promise.all([
    getOverview().catch(() => null),
    getCategories().then(
      (page) => page.items,
      () => null,
    ),
  ]);
  if (overview?.periods.length) {
    return linkEras(overview.periods, categories ?? []);
  }
  if (categories?.length) {
    return linkEras(periodsFromCategories(categories), categories);
  }
  throw new ApiError('Không tải được các thời kỳ lịch sử.', 503);
});

export async function getEra(
  slug: string,
): Promise<{ era: Era; prev: Era | null; next: Era | null } | null> {
  const eras = await getEras();
  const index = eras.findIndex((era) => era.slug === slug);
  if (index < 0) return null;
  return {
    era: eras[index],
    prev: eras[index - 1] ?? null,
    next: eras[index + 1] ?? null,
  };
}
