import {
  KgSnapshot,
  KgSnapshotClaim,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { ICoachFact } from '../interface/coach.interface';
import {
  claimText,
  draft,
  profileText,
  relationText,
} from '../retrieval/fact-text';

/**
 * Sổ dữ kiện của một lượt: bắt đầu từ `buildFacts` (lưu nguyên cho admin),
 * mỗi câu trả lời dẫn một dữ kiện qua đây. Dữ kiện đã có thì dùng lại số
 * của nó; chưa có (bị cắt vì `maxFacts`) thì thêm vào cuối với số mới — nên
 * mọi marker `[F{n}]` luôn trỏ tới một dữ kiện thật trong `facts`.
 */
export class FactLedger {
  private readonly facts: ICoachFact[];

  constructor(base: readonly ICoachFact[], private readonly snapshot: KgSnapshot) {
    this.facts = [...base];
  }

  get all(): ICoachFact[] {
    return this.facts;
  }

  profile(entityId: string): number | null {
    const entity = this.snapshot.entities.get(entityId);
    if (!entity) return null;
    return this.cite(profileText(entity, this.snapshot), [entityId], entity.sourceIds);
  }

  relation(relation: KgSnapshotRelation): number {
    return this.cite(
      relationText(relation, this.snapshot),
      [relation.head, relation.tail],
      relation.sourceIds,
    );
  }

  claim(claim: KgSnapshotClaim): number {
    return this.cite(
      claimText(claim, this.snapshot),
      [claim.topicEntityId],
      claim.positions.map(p => p.sourceId),
    );
  }

  private cite(text: string, ids: string[], sourceIds: readonly string[]): number {
    const found = this.facts.find(fact => fact.text === text);
    if (found) return found.n;
    const n = this.facts.reduce((max, fact) => Math.max(max, fact.n), 0) + 1;
    this.facts.push({ n, ...draft(text, ids, sourceIds, this.snapshot) });
    return n;
  }
}
