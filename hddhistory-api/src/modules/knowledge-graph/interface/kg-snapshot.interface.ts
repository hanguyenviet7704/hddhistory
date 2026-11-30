import { IKgPeriod, IKgSource } from './entity-profile.interface';

/** Bốn loại thực thể của đồ thị. Thực thể mang loại khác bị bỏ khỏi bản chụp. */
export type KgEntityType = 'figure' | 'event' | 'organization' | 'place';

export interface KgSnapshotEntity {
  readonly id: string;
  readonly type: KgEntityType;
  /** Tên đầy đủ, có thể kèm phần ngoặc: "Trần Hưng Đạo (Trần Quốc Tuấn)". */
  readonly name: string;
  readonly description?: string;
  readonly note?: string;
  /** Mốc thời gian dạng chữ, vd "1075–1077", "1258, 1285, 1288". */
  readonly date?: string;
  /** Tên gọi khác đã được người soạn duyệt; luôn là mảng, có thể rỗng. */
  readonly aliases: readonly string[];
  readonly periodId?: string;
  /** Id nguồn trích dẫn hồ sơ này (cạnh `CITED_BY`). */
  readonly sourceIds: readonly string[];
}

export interface KgSnapshotRelation {
  readonly head: string;
  /** Mã quan hệ, vd `led`; nhãn tiếng Việt ở `relationLabel`. */
  readonly type: string;
  readonly tail: string;
  readonly note?: string;
  readonly sourceIds: readonly string[];
}

export interface KgSnapshotClaimPosition {
  readonly sourceId: string;
  readonly text: string;
}

/** Nhận định mà các nguồn chưa thống nhất, về một thực thể. */
export interface KgSnapshotClaim {
  readonly id: string;
  readonly topicEntityId: string;
  readonly description: string;
  /** Theo đúng thứ tự trong tệp seed. */
  readonly positions: readonly KgSnapshotClaimPosition[];
}

/**
 * Toàn bộ đồ thị nạp vào bộ nhớ, bất biến.
 *
 * Mọi thực thể trong `entities` đều có một mục (có thể là mảng rỗng) trong
 * `outgoing`, `incoming` và `claimsByEntity`, nên `get(id)` với id đã biết
 * không bao giờ ra `undefined`. Quan hệ và nhận định trỏ tới thực thể không có
 * trong bản chụp đã bị lọc bỏ khi dựng.
 */
export interface KgSnapshot {
  readonly entities: ReadonlyMap<string, KgSnapshotEntity>;
  readonly periods: ReadonlyMap<string, IKgPeriod>;
  readonly sources: ReadonlyMap<string, IKgSource>;
  /** Theo `head`. */
  readonly outgoing: ReadonlyMap<string, readonly KgSnapshotRelation[]>;
  /** Theo `tail`. */
  readonly incoming: ReadonlyMap<string, readonly KgSnapshotRelation[]>;
  readonly claimsByEntity: ReadonlyMap<string, readonly KgSnapshotClaim[]>;
  readonly loadedAt: Date;
}

/**
 * Dữ liệu thô `KnowledgeGraphRepository.loadSnapshot` đọc ra, trước khi dựng
 * thành [KgSnapshot]. Mọi trường có thể null vì đồ thị được nạp bởi seeder
 * các phiên bản khác nhau (đồ thị nạp trước khi có ngày/bí danh/claim vẫn đọc
 * được).
 */
export interface KgSnapshotRows {
  entities: Array<{
    id: string;
    type: string | null;
    name: string | null;
    description?: string | null;
    note?: string | null;
    date?: string | null;
    aliases?: string[] | null;
    periodId?: string | null;
    sourceIds?: string[] | null;
  }>;
  relations: Array<{
    head: string;
    type: string | null;
    tail: string;
    note?: string | null;
    sourceIds?: string[] | null;
  }>;
  periods: Array<{
    id: string;
    name?: string | null;
    start?: string | null;
    end?: string | null;
  }>;
  sources: Array<{ id: string; title?: string | null; note?: string | null }>;
  claims: Array<{
    id: string;
    topicEntityId: string | null;
    description?: string | null;
    positions?: Array<{ sourceId: string | null; text: string | null }> | null;
  }>;
}
