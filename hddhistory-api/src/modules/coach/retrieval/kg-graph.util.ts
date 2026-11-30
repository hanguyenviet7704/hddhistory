import {
  KgSnapshot,
  KgSnapshotEntity,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

/**
 * Bỏ mọi phần `( … )` khỏi tên: "Trần Hưng Đạo (Trần Quốc Tuấn)" → "Trần Hưng
 * Đạo". Tên hiển thị của coach luôn là dạng này.
 */
export function stripParenthetical(name: string): string {
  return name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function displayName(entity: KgSnapshotEntity): string {
  return stripParenthetical(entity.name) || entity.name;
}

/** Mọi quan hệ chạm tới thực thể: ra trước, vào sau. */
export function relationsOf(
  id: string,
  snapshot: KgSnapshot,
): KgSnapshotRelation[] {
  return [
    ...(snapshot.outgoing.get(id) ?? []),
    ...(snapshot.incoming.get(id) ?? []),
  ];
}

export function degree(id: string, snapshot: KgSnapshot): number {
  return (
    (snapshot.outgoing.get(id)?.length ?? 0) +
    (snapshot.incoming.get(id)?.length ?? 0)
  );
}

export function otherEnd(relation: KgSnapshotRelation, id: string): string {
  return relation.head === id ? relation.tail : relation.head;
}

/** Láng giềng 1 bước theo thứ tự quan hệ xuất hiện, không trùng. */
export function neighbourIds(
  ids: readonly string[],
  snapshot: KgSnapshot,
): string[] {
  const seeds = new Set(ids);
  const seen = new Set<string>();
  for (const id of ids) {
    for (const relation of relationsOf(id, snapshot)) {
      const other = otherEnd(relation, id);
      if (!seeds.has(other)) seen.add(other);
    }
  }
  return [...seen];
}

/**
 * Láng giềng 1 bước "đáng hỏi" nhất: bậc cao trước, hoà thì giữ thứ tự xuất
 * hiện. Bậc cao nghĩa là đồ thị biết nhiều về nó — hỏi tiếp sẽ có dữ kiện.
 */
export function topNeighbours(
  ids: readonly string[],
  snapshot: KgSnapshot,
  max: number,
  exclude: readonly string[] = [],
): string[] {
  const skip = new Set(exclude);
  return neighbourIds(ids, snapshot)
    .filter(id => !skip.has(id))
    .map((id, order) => ({ id, order, degree: degree(id, snapshot) }))
    .sort((a, b) => b.degree - a.degree || a.order - b.order)
    .slice(0, max)
    .map(item => item.id);
}

/** Giữ các id có trong bản chụp, bỏ trùng, giữ thứ tự, tối đa `max`. */
export function existingIds(
  ids: readonly unknown[] | null | undefined,
  snapshot: KgSnapshot,
  max = Number.POSITIVE_INFINITY,
): string[] {
  const out: string[] = [];
  for (const id of ids ?? []) {
    if (out.length >= max) break;
    if (typeof id !== 'string' || !snapshot.entities.has(id)) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}
