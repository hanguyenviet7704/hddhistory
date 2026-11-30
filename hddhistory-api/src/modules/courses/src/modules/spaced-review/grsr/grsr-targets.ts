import type { IGrsrLink } from './grsr-propagation';

/**
 * Lọc liên kết về các đích hợp lệ; khi `cap` > 0 chỉ giữ `cap` đích có κ lớn
 * nhất (bằng nhau → keypointId nhỏ hơn trước), bỏ liên kết κ ≤ 0.
 */
export const strongestTargets = (
  links: ReadonlyMap<string, IGrsrLink>,
  eligible: (keypointId: string) => boolean,
  cap: number,
): Array<[string, IGrsrLink]> => {
  const kept = [...links].filter(([target]) => eligible(target));
  if (!(cap > 0)) return kept;

  return kept
    .filter(([, link]) => link.weight > 0)
    .sort(([ta, a], [tb, b]) =>
      b.weight !== a.weight ? b.weight - a.weight : ta < tb ? -1 : ta > tb ? 1 : 0,
    )
    .slice(0, cap);
};
