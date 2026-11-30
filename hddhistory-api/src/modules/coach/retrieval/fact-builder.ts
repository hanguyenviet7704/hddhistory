import { KgSnapshot, KgSnapshotRelation } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import {
  claimText,
  draft,
  FactDraft,
  profileText,
  relationText,
} from './fact-text';
import { existingIds, otherEnd, relationsOf } from './kg-graph.util';
import { ICoachFact } from '../interface/coach.interface';

export { claimText, profileText, relationText } from './fact-text';

export const DEFAULT_MAX_FACTS = 40;

export interface BuildFactsOptions {
  maxFacts?: number;
}

function relationKey(relation: KgSnapshotRelation): string {
  return `${relation.head}|${relation.type}|${relation.tail}`;
}

/** Xen kẽ các danh sách: phần tử 1 của mỗi danh sách, rồi phần tử 2… */
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map(list => list.length));
  for (let i = 0; i < longest; i += 1) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}

/**
 * Dữ kiện đánh số cho một lượt hỏi, từ các seed. Thuần, không I/O.
 *
 * Thứ tự ưu tiên (design §5d bước 5):
 * 1. hồ sơ mỗi seed;
 * 2. quan hệ 1 bước (ra và vào) của seed — xen kẽ giữa các seed để seed thứ
 *    ba không bị seed đầu nhiều quan hệ chiếm hết chỗ;
 * 3. nhận định tranh cãi về seed — luôn được giữ chỗ, vì nêu cả hai thuyết là
 *    luật cứng của coach, cắt mất là coach nói một chiều;
 * 4. hồ sơ ngắn láng giềng 1 bước;
 * 5. quan hệ 2 bước (của láng giềng), nếu còn chỗ.
 * Không lặp quan hệ; tối đa `maxFacts`.
 */
export function buildFacts(
  seedIds: readonly string[],
  snapshot: KgSnapshot,
  options: BuildFactsOptions = {},
): ICoachFact[] {
  const maxFacts = Math.max(1, options.maxFacts ?? DEFAULT_MAX_FACTS);
  const seeds = existingIds(seedIds, snapshot);
  const seedSet = new Set(seeds);

  const profiles = seeds.map(id => {
    const entity = snapshot.entities.get(id)!;
    return draft(profileText(entity, snapshot), [id], entity.sourceIds, snapshot);
  });

  const seenClaims = new Set<string>();
  const claims: FactDraft[] = [];
  for (const id of seeds) {
    for (const claim of snapshot.claimsByEntity.get(id) ?? []) {
      if (seenClaims.has(claim.id)) continue;
      seenClaims.add(claim.id);
      claims.push(
        draft(
          claimText(claim, snapshot),
          [claim.topicEntityId],
          claim.positions.map(p => p.sourceId),
          snapshot,
        ),
      );
    }
  }

  const usedRelations = new Set<string>();
  const oneHop = interleave(seeds.map(id => relationsOf(id, snapshot))).filter(
    relation => {
      const key = relationKey(relation);
      if (usedRelations.has(key)) return false;
      usedRelations.add(key);
      return true;
    },
  );

  const relationBudget = Math.max(0, maxFacts - profiles.length - claims.length);
  const relations = oneHop
    .slice(0, relationBudget)
    .map(relation =>
      draft(
        relationText(relation, snapshot),
        [relation.head, relation.tail],
        relation.sourceIds,
        snapshot,
      ),
    );
  // Quan hệ bị cắt vì hết chỗ không được "dùng" — nhưng cũng không được quay
  // lại ở bước 5 dưới danh nghĩa 2 bước.

  const facts: FactDraft[] = [...profiles, ...relations, ...claims].slice(
    0,
    maxFacts,
  );

  // Láng giềng theo thứ tự quan hệ 1 bước đã xen kẽ.
  const neighbours: string[] = [];
  for (const relation of oneHop) {
    const seed = seedSet.has(relation.head) ? relation.head : relation.tail;
    const other = otherEnd(relation, seed);
    if (!seedSet.has(other) && !neighbours.includes(other)) {
      neighbours.push(other);
    }
  }

  for (const id of neighbours) {
    if (facts.length >= maxFacts) break;
    const entity = snapshot.entities.get(id);
    if (!entity?.description) continue;
    facts.push(
      draft(
        `${entity.name}: ${entity.description}`,
        [id],
        entity.sourceIds,
        snapshot,
      ),
    );
  }

  for (const id of neighbours) {
    if (facts.length >= maxFacts) break;
    for (const relation of relationsOf(id, snapshot)) {
      if (facts.length >= maxFacts) break;
      const key = relationKey(relation);
      if (usedRelations.has(key)) continue;
      usedRelations.add(key);
      facts.push(
        draft(
          relationText(relation, snapshot),
          [relation.head, relation.tail],
          relation.sourceIds,
          snapshot,
        ),
      );
    }
  }

  return facts.map((fact, index) => ({ n: index + 1, ...fact }));
}
