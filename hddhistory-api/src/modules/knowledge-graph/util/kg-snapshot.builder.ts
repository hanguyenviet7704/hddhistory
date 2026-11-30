import { IKgPeriod, IKgSource } from '../interface/entity-profile.interface';
import {
  KgSnapshot,
  KgSnapshotClaim,
  KgSnapshotEntity,
  KgSnapshotRelation,
  KgSnapshotRows,
} from '../interface/kg-snapshot.interface';
import { isKgEntityType } from './kg-relation-labels';

/** Chuỗi đã trim, hoặc undefined nếu rỗng/không phải chuỗi. */
function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

/** Danh sách chuỗi đã trim, bỏ rỗng, bỏ trùng, giữ thứ tự. */
function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    const trimmed = text(item);
    if (trimmed) seen.add(trimmed);
  }
  return [...seen];
}

/**
 * Dựng [KgSnapshot] từ các dòng thô Neo4j trả về. Thuần, không I/O.
 *
 * Lọc bỏ thứ không dùng được thay vì ném lỗi: thực thể thiếu id/tên hoặc mang
 * loại ngoài bốn loại đã biết, quan hệ có một đầu không nằm trong bản chụp,
 * nhận định về thực thể không có. Một dòng hỏng trong đồ thị không được làm
 * sập cả coach. Mọi thứ trả ra đều bị đóng băng (`Object.freeze`), đúng với
 * hứa hẹn "bất biến" của bản chụp — nó được chia sẻ giữa mọi request.
 */
export function buildKgSnapshot(
  rows: KgSnapshotRows,
  loadedAt: Date = new Date(),
): KgSnapshot {
  const entities = new Map<string, KgSnapshotEntity>();
  for (const row of rows.entities ?? []) {
    const id = text(row.id);
    const name = text(row.name);
    if (!id || !name || !isKgEntityType(row.type)) continue;

    const entity: KgSnapshotEntity = {
      id,
      type: row.type,
      name,
      description: text(row.description),
      note: text(row.note),
      date: text(row.date),
      aliases: Object.freeze(textList(row.aliases)),
      periodId: text(row.periodId),
      sourceIds: Object.freeze(textList(row.sourceIds)),
    };
    entities.set(id, Object.freeze(entity));
  }

  const periods = new Map<string, IKgPeriod>();
  for (const row of rows.periods ?? []) {
    const id = text(row.id);
    if (!id) continue;
    periods.set(
      id,
      Object.freeze({
        id,
        name: text(row.name) ?? id,
        start: text(row.start) ?? '',
        end: text(row.end) ?? '',
      }),
    );
  }

  const sources = new Map<string, IKgSource>();
  for (const row of rows.sources ?? []) {
    const id = text(row.id);
    if (!id) continue;
    const note = text(row.note);
    sources.set(
      id,
      Object.freeze({
        id,
        title: text(row.title) ?? id,
        ...(note ? { note } : {}),
      }),
    );
  }

  const outgoing = new Map<string, KgSnapshotRelation[]>();
  const incoming = new Map<string, KgSnapshotRelation[]>();
  const claimsByEntity = new Map<string, KgSnapshotClaim[]>();
  for (const id of entities.keys()) {
    outgoing.set(id, []);
    incoming.set(id, []);
    claimsByEntity.set(id, []);
  }

  const seenRelations = new Set<string>();
  for (const row of rows.relations ?? []) {
    const type = text(row.type);
    if (!type || !entities.has(row.head) || !entities.has(row.tail)) continue;
    const key = `${row.head}|${type}|${row.tail}`;
    if (seenRelations.has(key)) continue;
    seenRelations.add(key);

    const relation: KgSnapshotRelation = Object.freeze({
      head: row.head,
      type,
      tail: row.tail,
      note: text(row.note),
      sourceIds: Object.freeze(textList(row.sourceIds)),
    });
    outgoing.get(row.head)!.push(relation);
    incoming.get(row.tail)!.push(relation);
  }

  for (const row of rows.claims ?? []) {
    const id = text(row.id);
    const topicEntityId = text(row.topicEntityId);
    const description = text(row.description);
    if (!id || !topicEntityId || !description) continue;
    if (!entities.has(topicEntityId)) continue;

    const positions = (row.positions ?? [])
      .map(position => ({
        sourceId: text(position?.sourceId),
        text: text(position?.text),
      }))
      .filter(
        (position): position is { sourceId: string; text: string } =>
          !!position.sourceId && !!position.text,
      )
      .map(position => Object.freeze(position));

    claimsByEntity.get(topicEntityId)!.push(
      Object.freeze({
        id,
        topicEntityId,
        description,
        positions: Object.freeze(positions),
      }),
    );
  }

  const freezeLists = <T>(map: Map<string, T[]>) => {
    for (const list of map.values()) Object.freeze(list);
    return map as ReadonlyMap<string, readonly T[]>;
  };

  return Object.freeze({
    entities,
    periods,
    sources,
    outgoing: freezeLists(outgoing),
    incoming: freezeLists(incoming),
    claimsByEntity: freezeLists(claimsByEntity),
    loadedAt,
  });
}
