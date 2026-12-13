import {
  KgAdminMeta,
  KgEntityCreate,
  KgEntityProfile,
  KgEntitySummary,
  KgEntityUpdate,
  KgExtractPreview,
  KgOverview,
  KgRelatedEntity,
  KgRelationCreate,
  KgRelationKey,
  KgSearchQuery,
} from "../types/interface/knowledgeGraph.interface";
import { unwrapApi } from "../utils/unwrapApi";
import axiosClient from "./axiosClient";

const list = <T>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value : [];

const normalizeProfile = (p: KgEntityProfile): KgEntityProfile => ({
  ...p,
  outgoing: list(p.outgoing),
  incoming: list(p.incoming),
  samePeriod: list(p.samePeriod),
  sources: list(p.sources),
});

/**
 * Đồ thị tri thức: đọc (`/knowledge-graph/*`) và sửa (`/knowledge-graph/admin/*`).
 * Neo4j là nguồn chuẩn; mỗi lần sửa được ghi thẳng vào đó và có hiệu lực ngay.
 */
export const knowledgeGraphService = {
  async getOverview(): Promise<KgOverview> {
    const res = await axiosClient.get("/knowledge-graph/overview");
    const data = unwrapApi<KgOverview>(res.data);
    return { ...data, periods: list(data?.periods) };
  },

  async search(params: KgSearchQuery): Promise<KgEntitySummary[]> {
    const res = await axiosClient.get("/knowledge-graph/entities", { params });
    return list(unwrapApi<KgEntitySummary[]>(res.data));
  },

  async getProfile(id: string): Promise<KgEntityProfile> {
    const res = await axiosClient.get(
      `/knowledge-graph/entities/${encodeURIComponent(id)}`,
    );
    return normalizeProfile(unwrapApi<KgEntityProfile>(res.data));
  },

  async getRelated(id: string): Promise<KgRelatedEntity[]> {
    const res = await axiosClient.get(
      `/knowledge-graph/entities/${encodeURIComponent(id)}/related`,
      { params: { maxHops: 2, limit: 30 } },
    );
    return list(unwrapApi<KgRelatedEntity[]>(res.data));
  },

  async updateEntity(
    id: string,
    payload: KgEntityUpdate,
  ): Promise<KgEntityProfile> {
    const res = await axiosClient.put(
      `/knowledge-graph/admin/entities/${encodeURIComponent(id)}`,
      payload,
    );
    return normalizeProfile(unwrapApi<KgEntityProfile>(res.data));
  },

  async getMeta(): Promise<KgAdminMeta> {
    const res = await axiosClient.get("/knowledge-graph/admin/meta");
    const data = unwrapApi<KgAdminMeta>(res.data);
    return {
      entityTypes: list(data?.entityTypes),
      relationTypes: list(data?.relationTypes),
      periods: list(data?.periods),
      sources: list(data?.sources),
    };
  },

  async createEntity(payload: KgEntityCreate): Promise<KgEntityProfile> {
    const res = await axiosClient.post("/knowledge-graph/admin/entities", payload);
    return normalizeProfile(unwrapApi<KgEntityProfile>(res.data));
  },

  async createRelation(payload: KgRelationCreate): Promise<void> {
    await axiosClient.post("/knowledge-graph/admin/relations", payload);
  },

  async deleteRelation(key: KgRelationKey): Promise<void> {
    await axiosClient.delete("/knowledge-graph/admin/relations", { params: key });
  },

  /** LLM đề xuất thực thể/quan hệ từ đoạn văn; chưa ghi gì vào đồ thị. */
  async extractPreview(payload: {
    text: string;
    sourceId?: string;
  }): Promise<KgExtractPreview> {
    const res = await axiosClient.post(
      "/knowledge-graph/admin/extract-preview",
      payload,
      { timeout: 120_000 },
    );
    const data = unwrapApi<KgExtractPreview>(res.data);
    return {
      entities: list(data?.entities),
      relations: list(data?.relations),
      rejected: list(data?.rejected),
    };
  },

  async refreshSnapshot(): Promise<{ entities: number }> {
    const res = await axiosClient.post("/knowledge-graph/admin/refresh-snapshot");
    return unwrapApi<{ entities: number }>(res.data);
  },
};
