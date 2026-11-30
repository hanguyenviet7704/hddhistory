import {
  KgSnapshot,
  KgSnapshotClaim,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { FactLedger } from './fact-ledger';
import {
  cited,
  claimSentences,
  profileSentence,
  relationSentence,
  whenSentence,
} from './sentence-templates';

/** Số câu dẫn nguồn tối đa của một câu trả lời (chưa tính các ý của nhận định). */
export const MAX_ANSWER_SENTENCES = 5;

/**
 * Câu trả lời đang dựng: các câu, mỗi câu dẫn một dữ kiện; một dữ kiện chỉ
 * được nói một lần. Câu không dẫn nguồn (`note`) chỉ dùng cho lời nhận xét
 * về chính câu hỏi ("tư liệu không ghi…"), không bao giờ cho dữ kiện.
 */
export class AnswerDraft {
  readonly sentences: string[] = [];
  private readonly used = new Set<number>();
  private factSentences = 0;

  constructor(
    readonly snapshot: KgSnapshot,
    readonly ledger: FactLedger,
    private readonly max = MAX_ANSWER_SENTENCES,
  ) {}

  get full(): boolean {
    return this.factSentences >= this.max;
  }

  get count(): number {
    return this.factSentences;
  }

  note(text: string): void {
    this.sentences.push(text);
  }

  relation(relation: KgSnapshotRelation): boolean {
    if (this.full) return false;
    return this.push(relationSentence(relation, this.snapshot), this.ledger.relation(relation));
  }

  profile(id: string): boolean {
    const entity = this.snapshot.entities.get(id);
    if (!entity || this.full) return false;
    if (!entity.description && !entity.date) return false;
    return this.push(profileSentence(entity), this.ledger.profile(id)!);
  }

  when(id: string): boolean {
    const entity = this.snapshot.entities.get(id);
    const text = entity ? whenSentence(entity) : null;
    if (!text || this.full) return false;
    return this.push(text, this.ledger.profile(id)!);
  }

  /** Mọi nguồn của nhận định, cùng dẫn một dữ kiện — không cắt nguồn nào. */
  claim(claim: KgSnapshotClaim): boolean {
    const n = this.ledger.claim(claim);
    if (this.used.has(n)) return false;
    this.used.add(n);
    this.factSentences += 1;
    for (const line of claimSentences(claim, this.snapshot)) {
      this.sentences.push(cited(line, n));
    }
    return true;
  }

  /** Câu có sẵn, dẫn dữ kiện `n` (vd câu xếp hạng "sớm nhất"). */
  custom(core: string, n: number): boolean {
    if (this.full) return false;
    return this.push(core, n, true);
  }

  text(): string {
    return this.sentences.join(' ');
  }

  private push(core: string, n: number, allowRepeat = false): boolean {
    if (this.used.has(n) && !allowRepeat) return false;
    this.used.add(n);
    this.factSentences += 1;
    this.sentences.push(cited(core, n));
    return true;
  }
}
