/**
 * Thời kỳ lịch sử: nối 12 thời kỳ của đồ thị tri thức với 12 chủ đề (category)
 * mang ảnh bìa. Thuần — chỉ `import type`, chạy được dưới `node --test`.
 */

export interface Era {
  id: string;
  slug: string;
  /** Thứ tự 1…12 theo dòng thời gian. */
  order: number;
  name: string;
  start: string;
  end: string;
  entityCount: number;
  categoryId: string | null;
  image: string | null;
}

export interface PeriodLike {
  id: string;
  name: string;
  start: string;
  end: string;
  entityCount?: number;
}

export interface CategoryLike {
  _id: string;
  index?: number;
  image?: string;
}

/** 'p09_tayson' → 'tayson', 'p03_ngo_dinh_tienle' → 'ngo-dinh-tienle'. */
export function eraSlug(periodId: string): string {
  return periodId.replace(/^p\d+_/, '').replace(/_/g, '-');
}

/**
 * Chủ đề khớp một thời kỳ nếu đường dẫn ảnh chứa `/<periodId>.` (ảnh được đặt
 * tên theo id thời kỳ), không thì chủ đề có `index` bằng vị trí thời kỳ
 * (index của API bắt đầu từ 0).
 */
export function linkEras(
  periods: PeriodLike[],
  categories: CategoryLike[],
): Era[] {
  return periods.map((period, position) => {
    const category =
      categories.find((c) => c.image?.includes(`/${period.id}.`)) ??
      categories.find((c) => c.index === position) ??
      null;
    return {
      id: period.id,
      slug: eraSlug(period.id),
      order: position + 1,
      name: period.name,
      start: period.start,
      end: period.end,
      entityCount: period.entityCount ?? 0,
      categoryId: category?._id ?? null,
      image: category?.image || null,
    };
  });
}
