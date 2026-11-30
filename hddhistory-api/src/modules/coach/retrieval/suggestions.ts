import {
  KgEntityType,
  KgSnapshot,
  KgSnapshotEntity,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { isDenylistedSurfaceForm } from './entity-linker';
import {
  degree,
  displayName,
  existingIds,
  otherEnd,
  relationsOf,
  topNeighbours,
} from './kg-graph.util';

/**
 * Câu hỏi gợi ý — thuần, không LLM (design §5e).
 *
 * Mỗi câu phải khớp lại được bằng linker khi người học bấm vào (bấm gợi ý mà
 * coach lại đi hỏi Gemini "ý bạn là ai?" thì vô lý), nên tên trong câu là tên
 * bỏ ngoặc — luôn là một dạng bề mặt — trừ khi dạng đó bị denylist, lúc ấy
 * dùng bí danh đầu tiên còn khớp được ("Công cuộc Đổi mới" thay "Đổi Mới").
 */

export const MAX_SUGGESTIONS = 3;

function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('vi') + text.slice(1) : text;
}

/** Tên dùng trong câu gợi ý. `atStart`: đứng đầu câu thì viết hoa chữ đầu. */
export function questionName(entity: KgSnapshotEntity, atStart = false): string {
  const name = displayName(entity);
  if (!isDenylistedSurfaceForm(name)) return name;

  const alias = entity.aliases.find(a => !isDenylistedSurfaceForm(a));
  if (!alias) return name;
  return atStart ? capitalize(alias) : alias;
}

function relatedEvent(
  entity: KgSnapshotEntity,
  snapshot: KgSnapshot,
): KgSnapshotEntity | undefined {
  // Quan hệ ra trước (nhân vật "lãnh đạo"/"tham gia" sự kiện), rồi quan hệ vào.
  for (const relation of relationsOf(entity.id, snapshot)) {
    const other = snapshot.entities.get(otherEnd(relation, entity.id));
    if (other?.type === 'event') return other;
  }
  return undefined;
}

function hasLeader(entity: KgSnapshotEntity, snapshot: KgSnapshot): boolean {
  return (snapshot.incoming.get(entity.id) ?? []).some(r => r.type === 'led');
}

/** Các câu gợi ý cho MỘT thực thể, theo loại. */
export function suggestionsForEntity(
  id: string,
  snapshot: KgSnapshot,
): string[] {
  const entity = snapshot.entities.get(id);
  if (!entity) return [];

  const lead = questionName(entity, true);
  const inner = questionName(entity);
  switch (entity.type) {
    case 'figure': {
      const out = [`${lead} là ai?`];
      const event = relatedEvent(entity, snapshot);
      if (event) {
        out.push(`${lead} có vai trò gì trong ${questionName(event)}?`);
      }
      return out;
    }
    case 'event': {
      const out = [`${lead} diễn ra thế nào?`];
      if (hasLeader(entity, snapshot)) out.push(`Ai lãnh đạo ${inner}?`);
      return out;
    }
    case 'organization':
      return [`${lead} được thành lập ra sao?`];
    case 'place':
      return [`${lead} gắn với những sự kiện nào?`];
    default:
      return [];
  }
}

/**
 * Gợi ý cho nhiều thực thể: câu thứ nhất của mỗi thực thể, rồi câu thứ hai…
 * — để ba gợi ý là về ba thứ khác nhau chứ không phải ba câu về một người.
 */
export function suggestionsForEntities(
  ids: readonly string[],
  snapshot: KgSnapshot,
  max = MAX_SUGGESTIONS,
): string[] {
  const perEntity = existingIds(ids, snapshot).map(id =>
    suggestionsForEntity(id, snapshot),
  );
  const out: string[] = [];
  const longest = Math.max(0, ...perEntity.map(list => list.length));
  for (let i = 0; i < longest && out.length < max; i += 1) {
    for (const list of perEntity) {
      if (out.length >= max) break;
      if (i < list.length && !out.includes(list[i])) out.push(list[i]);
    }
  }
  return out;
}

const OPENING_TYPES: readonly KgEntityType[] = ['figure', 'organization', 'event'];

/**
 * Ba thực thể mở đầu cho cuộc trò chuyện tự do: bậc cao nhất của mỗi loại
 * nhân vật / triều đại–tổ chức / sự kiện. Hoà bậc thì giữ thứ tự của đồ thị.
 */
export function openingEntityIds(snapshot: KgSnapshot): string[] {
  const best = new Map<KgEntityType, { id: string; degree: number }>();
  for (const entity of snapshot.entities.values()) {
    if (!OPENING_TYPES.includes(entity.type)) continue;
    const d = degree(entity.id, snapshot);
    const current = best.get(entity.type);
    if (!current || d > current.degree) {
      best.set(entity.type, { id: entity.id, degree: d });
    }
  }
  return OPENING_TYPES.map(type => best.get(type)?.id).filter(
    (id): id is string => !!id,
  );
}

/**
 * 3 câu mở đầu của một cuộc trò chuyện. Có thực thể ngữ cảnh thì hỏi về
 * chúng, thiếu thì bù bằng láng giềng bậc cao; không có thì như trò chuyện
 * tự do.
 */
export function suggestionsForContext(
  contextEntityIds: readonly string[],
  snapshot: KgSnapshot,
  max = MAX_SUGGESTIONS,
): string[] {
  const context = existingIds(contextEntityIds, snapshot);
  if (!context.length) {
    return suggestionsForEntities(openingEntityIds(snapshot), snapshot, max);
  }

  const out = suggestionsForEntities(context, snapshot, max);
  if (out.length < max) {
    for (const question of suggestionsForEntities(
      topNeighbours(context, snapshot, max),
      snapshot,
      max,
    )) {
      if (out.length >= max) break;
      if (!out.includes(question)) out.push(question);
    }
  }
  return out;
}
