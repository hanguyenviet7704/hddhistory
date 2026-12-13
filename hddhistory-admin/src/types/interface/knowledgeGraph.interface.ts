export interface KgPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
  entityCount?: number;
}

export interface KgSource {
  id: string;
  title: string;
  note?: string;
}

export interface KgEntitySummary {
  id: string;
  type: string;
  name: string;
  description?: string;
  aliases?: string[];
  date?: string;
}

export interface KgRelation {
  relation: string;
  entity: KgEntitySummary;
  note?: string;
  sources?: KgSource[];
}

export interface KgEntityProfile extends KgEntitySummary {
  note?: string;
  period?: KgPeriod;
  outgoing: KgRelation[];
  incoming: KgRelation[];
  samePeriod: KgEntitySummary[];
  sources: KgSource[];
}

export interface KgRelatedEntity extends KgEntitySummary {
  hops: number;
  via: string[];
}

export interface KgOverview {
  periods: KgPeriod[];
}

export interface KgSearchQuery {
  q?: string;
  type?: string;
  periodId?: string;
  limit?: number;
}

export interface KgEntityUpdate {
  name?: string;
  type?: string;
  aliases?: string[];
  description?: string;
  note?: string;
  date?: string;
  /** null = bỏ thời kỳ; vắng = giữ nguyên. */
  periodId?: string | null;
  /** Thay toàn bộ danh sách nguồn. */
  sourceIds?: string[];
}

export interface KgEntityCreate extends KgEntityUpdate {
  /** Bỏ trống thì kg-service tự sinh từ tên. */
  id?: string;
  name: string;
  type: string;
}

export interface KgRelationKey {
  head: string;
  type: string;
  tail: string;
}

export interface KgRelationCreate extends KgRelationKey {
  note?: string;
  sourceIds?: string[];
}

export interface KgOption {
  id: string;
  label: string;
}

/** Danh mục cho form sửa đồ thị. */
export interface KgAdminMeta {
  entityTypes: KgOption[];
  relationTypes: KgOption[];
  periods: KgPeriod[];
  sources: KgSource[];
}

/** Đề xuất trích từ một đoạn văn bằng LLM; chưa ghi vào đồ thị. */
export interface KgExtractEntity {
  status: "new" | "existing" | "similar";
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
}

export interface KgExtractRelation {
  status: "new" | "duplicate" | "inverse_duplicate" | "needs_review";
  head: { name: string; id: string | null; status: string };
  relation: string;
  tail: { name: string; id: string | null; status: string };
  quote: string;
  canAddSource?: boolean;
  otherRelationsBetween?: string[];
  mergedFrom?: number;
}

export interface KgExtractPreview {
  entities: KgExtractEntity[];
  relations: KgExtractRelation[];
  rejected: { kind: "entity" | "relation"; item: any; reasons: string[] }[];
}
