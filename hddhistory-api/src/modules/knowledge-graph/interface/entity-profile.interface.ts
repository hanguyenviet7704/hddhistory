/** Bốn loại thực thể của đồ thị. */
export type KgEntityType = 'figure' | 'event' | 'organization' | 'place';

export interface IKgPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface IKgSource {
  id: string;
  title: string;
  note?: string;
}

/** Thực thể ở dạng rút gọn, dùng trong danh sách và ở hai đầu quan hệ. */
export interface IKgEntitySummary {
  id: string;
  type: string;
  name: string;
  description?: string;
  /** Tên gọi khác (miếu hiệu, tên húy, tên thường gọi…). */
  aliases?: string[];
  /** Mốc thời gian dạng chữ, vd "sinh khoảng năm 1228, mất năm 1300". */
  date?: string;
}

/** Một quan hệ đã gắn sẵn thực thể ở đầu kia. */
export interface IKgRelation {
  relation: string;
  entity: IKgEntitySummary;
  /** Ghi chú của người soạn về chính quan hệ này (thuyết khác, phạm vi…). */
  note?: string;
  /** Nguồn ghi nhận quan hệ. */
  sources?: IKgSource[];
}

/** Một lập trường của một nguồn trong nhận định còn tranh cãi. */
export interface IKgClaimPosition {
  source: IKgSource;
  text: string;
}

/** Điều các nguồn chưa thống nhất về thực thể này. */
export interface IKgClaim {
  id: string;
  description: string;
  positions: IKgClaimPosition[];
}

/** Hồ sơ đầy đủ của một thực thể: là ai, đã làm gì, liên quan tới những gì. */
export interface IKgEntityProfile extends IKgEntitySummary {
  note?: string;
  period?: IKgPeriod;
  /** Quan hệ mà thực thể này là chủ thể — "đã làm gì". */
  outgoing: IKgRelation[];
  /** Quan hệ mà thực thể này là đối tượng — "được ai nhắc tới". */
  incoming: IKgRelation[];
  samePeriod: IKgEntitySummary[];
  sources: IKgSource[];
  claims: IKgClaim[];
}

/** Một thời kỳ kèm số thực thể — mục lục để duyệt cả đồ thị. */
export interface IKgPeriodOverview extends IKgPeriod {
  entityCount: number;
}

/** Toàn cảnh đồ thị: các thời kỳ theo thứ tự và quy mô dữ liệu. */
export interface IKgOverview {
  periods: IKgPeriodOverview[];
  totals: {
    entities: number;
    relations: number;
    claims: number;
    byType: Record<string, number>;
  };
}

/** Một thực thể liên quan kèm khoảng cách trên đồ thị. */
export interface IKgRelatedEntity extends IKgEntitySummary {
  /** Số bước ngắn nhất từ thực thể gốc tới thực thể này. */
  hops: number;
  /** Các loại quan hệ nối hai thực thể trên đường đi ngắn nhất. */
  via: string[];
}

/** Danh mục cho form sửa đồ thị trên admin (`GET /v1/admin/meta` của kg-service). */
export interface IKgAdminMeta {
  entityTypes: { id: string; label: string }[];
  relationTypes: { id: string; label: string }[];
  periods: IKgPeriod[];
  sources: { id: string; title: string; note?: string }[];
}

/** Kết quả thêm/xoá một quan hệ; `graphVersion` là phiên bản đồ thị sau khi ghi. */
export interface IKgRelationWrite {
  head: string;
  type: string;
  tail: string;
  graphVersion: string | null;
}

/** Đề xuất trích từ một đoạn văn (`POST /v1/extract/preview` của kg-service). */
export interface IKgExtractPreview {
  entities: {
    status: 'new' | 'existing' | 'similar';
    name: string;
    type: string;
    aliases: string[];
    description: string;
    date: string;
    quote: string;
    matchIds: string[];
    newAliases?: string[];
    note?: string;
    mergedFrom?: number;
  }[];
  relations: {
    status: 'new' | 'duplicate' | 'inverse_duplicate' | 'needs_review';
    head: { name: string; id: string | null; status: string };
    relation: string;
    tail: { name: string; id: string | null; status: string };
    quote: string;
    canAddSource?: boolean;
    otherRelationsBetween?: string[];
    mergedFrom?: number;
  }[];
  rejected: { kind: 'entity' | 'relation'; item: unknown; reasons: string[] }[];
  summary: Record<string, unknown>;
}
