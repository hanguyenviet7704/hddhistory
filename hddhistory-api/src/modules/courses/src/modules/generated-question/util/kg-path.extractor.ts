import {
  KgSnapshot,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { relationLabel } from 'src/modules/knowledge-graph/util/kg-relation-labels';

import { IKgPath } from '../interface/generated-question.interface';

/**
 * Quan hệ nhân quả / thời gian / tham gia — loại cạnh hỏi được thành câu có
 * một đáp án đúng. Quan hệ kiểu `contemporary_with`, `married` bị bỏ vì sinh
 * ra câu đố vặt chứ không kiểm tra hiểu diễn biến.
 */
export const QG_FOCUS_RELATIONS: ReadonlySet<string> = new Set([
  'led_to',
  'resulted_in',
  'preceded',
  'followed',
  'part_of',
  'participated_in',
  'initiated',
  'ended',
  'led',
  'occurred_at',
]);

export interface IKgPathQuery {
  count: number;
  /** Chỉ lấy đường đi có cạnh đầu chạm một trong các thực thể này. */
  anchorEntityIds?: string[];
  /** Mọi cạnh phải chạm ít nhất một thực thể thuộc thời kỳ này. */
  periodId?: string;
  /** Cùng seed + cùng đồ thị → cùng tập đường đi (để tái lập). */
  seed?: number;
}

/** PRNG mulberry32 — nhỏ, đủ đều, tái lập được theo seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "Đầu (ngày) — nhãn quan hệ → Đuôi (ngày)", đúng dạng đã đo ở thực nghiệm. */
export function factText(snapshot: KgSnapshot, r: KgSnapshotRelation): string {
  const label = (id: string) => {
    const e = snapshot.entities.get(id);
    if (!e) return id;
    return e.date ? `${e.name} (${e.date})` : e.name;
  };
  return `${label(r.head)} — ${relationLabel(r.type)} → ${label(r.tail)}`;
}

const edgeKey = (r: KgSnapshotRelation) => `${r.head}|${r.type}|${r.tail}`;

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Mọi đường đi ứng viên 1–2 bước thỏa bộ lọc, không trùng (theo tập cạnh). */
export function candidatePaths(
  snapshot: KgSnapshot,
  query: Omit<IKgPathQuery, 'count' | 'seed'>,
): KgSnapshotRelation[][] {
  const relations: KgSnapshotRelation[] = [];
  for (const list of snapshot.outgoing.values()) {
    for (const r of list) {
      if (QG_FOCUS_RELATIONS.has(r.type)) relations.push(r);
    }
  }

  const byNode = new Map<string, KgSnapshotRelation[]>();
  for (const r of relations) {
    for (const id of [r.head, r.tail]) {
      byNode.set(id, [...(byNode.get(id) ?? []), r]);
    }
  }

  const { periodId } = query;
  const anchors = new Set(query.anchorEntityIds ?? []);
  // Một đầu thuộc thời kỳ, và không có SỰ KIỆN nào của thời kỳ khác: "Pháp"
  // thuộc Pháp thuộc nhưng cạnh "Pháp — tham gia → Chiến dịch Biên giới 1950"
  // vẫn là chuyện năm 1950. Nhân vật/tổ chức/địa danh thì sống qua nhiều thời kỳ.
  const inPeriod = (r: KgSnapshotRelation) => {
    if (!periodId) return true;
    const ends = [r.head, r.tail].map(id => snapshot.entities.get(id));
    return (
      ends.some(e => e?.periodId === periodId) &&
      ends.every(e => e?.type !== 'event' || e.periodId === periodId)
    );
  };
  const touchesAnchor = (r: KgSnapshotRelation) =>
    !anchors.size || anchors.has(r.head) || anchors.has(r.tail);

  const seen = new Set<string>();
  const out: KgSnapshotRelation[][] = [];
  const push = (path: KgSnapshotRelation[]) => {
    const key = path.map(edgeKey).sort().join('#');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(path);
  };

  for (const r of relations) {
    if (!inPeriod(r) || !touchesAnchor(r)) continue;
    push([r]);
    for (const r2 of [...(byNode.get(r.tail) ?? []), ...(byNode.get(r.head) ?? [])]) {
      if (r2 !== r && inPeriod(r2)) push([r, r2]);
    }
  }

  return out;
}

/**
 * Lấy `count` đường đi, xen kẽ 1 bước và 2 bước (thiếu loại nào thì bù bằng
 * loại kia). Thuần: chỉ đọc bản chụp đồ thị trong bộ nhớ.
 */
export function extractKgPaths(
  snapshot: KgSnapshot,
  query: IKgPathQuery,
): IKgPath[] {
  const random = seededRandom(query.seed ?? Date.now());
  const all = shuffle(candidatePaths(snapshot, query), random);
  const oneHop = all.filter(p => p.length === 1);
  const twoHop = all.filter(p => p.length === 2);

  const picked: KgSnapshotRelation[][] = [];
  while (picked.length < query.count && (oneHop.length || twoHop.length)) {
    const preferTwo = picked.length % 2 === 1;
    const next = (preferTwo ? twoHop : oneHop).shift() ??
      (preferTwo ? oneHop : twoHop).shift();
    if (next) picked.push(next);
  }

  return picked.map(edges => ({
    edges: edges.map(r => ({ head: r.head, relation: r.type, tail: r.tail })),
    facts: edges.map(r => factText(snapshot, r)),
    entityIds: [...new Set(edges.flatMap(r => [r.head, r.tail]))].sort(),
    periodId: query.periodId,
  }));
}
