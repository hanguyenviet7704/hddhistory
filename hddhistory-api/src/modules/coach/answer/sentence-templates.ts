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

import { whenPhrase } from './date-utils';
import { sourceTitle } from '../retrieval/fact-text';
import { displayName } from '../retrieval/kg-graph.util';

/**
 * Mẫu câu tiếng Việt dựng từ dữ kiện đồ thị. Mỗi câu chỉ nói lại đúng chữ của
 * MỘT dữ kiện (tên, nhãn quan hệ, mốc, mô tả) — không thêm ý nào ngoài đồ thị.
 */

/** Nhãn quan hệ mà bảng chung của app chưa có — chỉ dùng trong câu trả lời. */
const EXTRA_LABELS: Readonly<Record<string, string>> = {
  native_of: 'quê ở',
  sibling_of: 'là anh chị em với',
};

export function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('vi') + text.slice(1) : text;
}

function trimEnd(text: string): string {
  return text.trim().replace(/[\s.!?…;:,]+$/u, '');
}

/** "{câu} [F{n}]." — marker trước dấu chấm, chữ đầu viết hoa. */
export function cited(core: string, n: number): string {
  return `${capitalize(trimEnd(core))} [F${n}].`;
}

export function nameOf(id: string, snapshot: KgSnapshot): string {
  const entity = snapshot.entities.get(id);
  return entity ? displayName(entity) : id;
}

export function labelOf(type: string): string {
  return EXTRA_LABELS[type] ?? relationLabel(type);
}

/** "{A} {nhãn} {B} ({ghi chú})". */
export function relationSentence(
  relation: KgSnapshotRelation,
  snapshot: KgSnapshot,
): string {
  const base = `${nameOf(relation.head, snapshot)} ${labelOf(relation.type)} ${nameOf(
    relation.tail,
    snapshot,
  )}`;
  return relation.note ? `${base} (${trimEnd(relation.note)})` : base;
}

/** "{Tên} là {loại} ({mốc}): {mô tả}". */
export function profileSentence(entity: KgSnapshotEntity): string {
  const type = entityTypeLabel(entity.type).toLocaleLowerCase('vi');
  const date = entity.date ? ` (${entity.date})` : '';
  const body = entity.description ? `: ${trimEnd(entity.description)}` : '';
  return `${displayName(entity)} là ${type}${date}${body}`;
}

const WHEN_PREFIX = /^(\d|năm|ngày|tháng|từ|khoảng|thế kỷ|đầu|cuối|giữa|mùa)/i;

/** Câu trả lời "khi nào" từ mốc của thực thể; không có mốc → null. */
export function whenSentence(entity: KgSnapshotEntity): string | null {
  if (!entity.date) return null;
  const name = displayName(entity);
  const when = whenPhrase(entity.date);
  const tail = entity.description ? `. ${trimEnd(entity.description)}` : '';
  if (entity.type === 'event' && WHEN_PREFIX.test(when)) {
    return `${name} diễn ra ${when}${tail}`;
  }
  if (entity.type === 'organization' && /^từ năm/.test(when)) {
    return `${name} tồn tại ${when}${tail}`;
  }
  return `${name}: ${entity.date}${tail}`;
}

/** Câu mở của một nhận định tranh cãi, rồi mỗi nguồn một ý — đủ mọi nguồn. */
export function claimSentences(
  claim: KgSnapshotClaim,
  snapshot: KgSnapshot,
): string[] {
  return [
    `Các nguồn chưa thống nhất: ${trimEnd(claim.description)}`,
    ...claim.positions.map(
      p => `Theo ${sourceTitle(snapshot, p.sourceId)}: ${trimEnd(p.text)}`,
    ),
  ];
}

/**
 * "Trong tư liệu, vua trị vì sớm nhất gắn với {Tổ chức} là {Tên} (…)" — nói
 * đúng cách suy ra (so mốc năm trong đồ thị), không khẳng định hơn thế.
 */
export function rankSentence(
  entity: KgSnapshotEntity,
  anchor: KgSnapshotEntity,
  rank: 'first' | 'last',
  role: string,
): string {
  const word = rank === 'first' ? 'sớm nhất' : 'muộn nhất';
  const date = entity.date ? ` (${entity.date})` : '';
  return `Trong tư liệu, ${role} ${word} gắn với ${displayName(
    anchor,
  )} là ${displayName(entity)}${date}`;
}
