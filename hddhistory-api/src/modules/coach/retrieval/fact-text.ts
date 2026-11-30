import {
  KgSnapshot,
  KgSnapshotClaim,
  KgSnapshotEntity,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import {
  entityTypeLabel,
  relationLabel,
} from 'src/modules/knowledge-graph/util/kg-relation-labels';

import { findEntityMentions } from './entity-linker';
import { displayName } from './kg-graph.util';
import { ICoachFact } from '../interface/coach.interface';

/** Chữ của từng loại dữ kiện — dùng chung cho fact-builder và bộ viết câu trả lời. */

export type FactDraft = Omit<ICoachFact, 'n'>;

export function unique(ids: Iterable<string>): string[] {
  return [...new Set(ids)];
}

export function sourceTitle(snapshot: KgSnapshot, id: string): string {
  return snapshot.sources.get(id)?.title ?? id;
}

/**
 * `entityIds` = các thực thể dựng nên dữ kiện + mọi thực thể linker nhận ra
 * trong chữ của nó. Phần sau quan trọng: mô tả của Trần Hưng Đạo có thể nhắc
 * "Thăng Long", câu trả lời nhắc lại "Thăng Long" là đúng dữ kiện — validator
 * phải thấy thăng_long trong tập này, không thì loại oan.
 */
export function draft(
  text: string,
  explicit: string[],
  sourceIds: readonly string[],
  snapshot: KgSnapshot,
): FactDraft {
  const mentioned = findEntityMentions(text, snapshot).map(m => m.entityId);
  return {
    text,
    entityIds: unique([...explicit, ...mentioned]),
    sourceIds: unique(sourceIds),
  };
}

/**
 * "{tên} — {loại}; thời kỳ {thời kỳ} ({bắt đầu} – {kết thúc}); {mốc}: {mô tả} {ghi chú}"
 * — phần nào thiếu thì bỏ phần đó.
 */
export function profileText(
  entity: KgSnapshotEntity,
  snapshot: KgSnapshot,
): string {
  let head = `${entity.name} — ${entityTypeLabel(entity.type).toLocaleLowerCase('vi')}`;

  const period = entity.periodId
    ? snapshot.periods.get(entity.periodId)
    : undefined;
  if (period) {
    const range =
      period.start && period.end
        ? `${period.start} – ${period.end}`
        : period.start || period.end;
    head += `; thời kỳ ${period.name}${range ? ` (${range})` : ''}`;
  }
  if (entity.date) head += `; ${entity.date}`;

  const body = [entity.description, entity.note].filter(Boolean).join(' ');
  return body ? `${head}: ${body}` : head;
}

/** "{head} {nhãn quan hệ} {tail}{. ghi chú}" */
export function relationText(
  relation: KgSnapshotRelation,
  snapshot: KgSnapshot,
): string {
  const head = snapshot.entities.get(relation.head);
  const tail = snapshot.entities.get(relation.tail);
  const base = `${head ? displayName(head) : relation.head} ${relationLabel(
    relation.type,
  )} ${tail ? displayName(tail) : relation.tail}`;
  return relation.note ? `${base}. ${relation.note}` : base;
}

/** "Các nguồn chưa thống nhất: {mô tả} {nguồn A}: {ý}; {nguồn B}: {ý}" */
export function claimText(claim: KgSnapshotClaim, snapshot: KgSnapshot): string {
  // Mỗi ý bỏ dấu câu cuối rồi nối bằng "; ", chấm ở cuối cả chuỗi — tránh
  // "…nước Văn Lang.; Lịch sử…".
  const positions = claim.positions
    .map(
      p =>
        `${sourceTitle(snapshot, p.sourceId)}: ${p.text.replace(/[\s.;]+$/, '')}`,
    )
    .join('; ');
  return `Các nguồn chưa thống nhất: ${claim.description}${
    positions ? ` ${positions}.` : ''
  }`;
}

