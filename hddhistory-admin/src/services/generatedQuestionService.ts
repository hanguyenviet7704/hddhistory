import axiosClient from "./axiosClient";

export type GeneratedQuestionStatus = "draft" | "approved" | "rejected";

export interface KgPathEdge {
  head: string;
  relation: string;
  tail: string;
}

export interface GeneratedQuestion {
  _id: string;
  keypointId: string | null;
  keypointOverlap: number;
  keypoint?: { _id: string; title?: Record<string, string> } | null;
  entityIds: string[];
  periodId: string | null;
  kgPath: KgPathEdge[];
  /** Dữ kiện đúng như đã đưa vào prompt, [1], [2]… theo thứ tự. */
  facts: string[];
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  usedFacts: number[];
  model: string;
  promptVersion: string;
  validation?: { passed: boolean; violations: string[]; warnings: string[] };
  status: GeneratedQuestionStatus;
  editedAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: { name?: string; email?: string } | null;
  rejectReason?: string | null;
  publishedLearningItemId?: string | null;
  publishedQuestionId?: string | null;
  createdAt: string;
}

export interface GeneratedQuestionListQuery {
  status?: GeneratedQuestionStatus | "";
  periodId?: string;
  keypointId?: string;
  search?: string;
  page?: number;
  take?: number;
}

export interface GenerateQuestionsPayload {
  entityId?: string;
  keypointId?: string;
  periodId?: string;
  count?: number;
  seed?: number;
}

export type GeneratedQuestionEdit = Partial<
  Pick<GeneratedQuestion, "question" | "options" | "answer" | "explanation">
> & { keypointId?: string };

/** Bỏ khoá rỗng để server không nhận `status=` hay `periodId=`. */
const clean = <T extends object>(params: T) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null),
  );

export const generatedQuestionService = {
  async list(query: GeneratedQuestionListQuery) {
    const res = await axiosClient.get("/generated-questions", { params: clean(query) });
    return res.data;
  },

  async get(id: string) {
    const res = await axiosClient.get(`/generated-questions/${id}`);
    return res.data;
  },

  async generate(payload: GenerateQuestionsPayload) {
    // Mỗi câu là một lượt gọi mô hình — 20 câu có thể mất cả phút.
    const res = await axiosClient.post("/generated-questions/generate", clean(payload), {
      timeout: 5 * 60 * 1000,
    });
    return res.data;
  },

  async update(id: string, payload: GeneratedQuestionEdit) {
    const res = await axiosClient.patch(`/generated-questions/${id}`, payload);
    return res.data;
  },

  async approve(id: string) {
    const res = await axiosClient.post(`/generated-questions/${id}/approve`);
    return res.data;
  },

  async reject(id: string, reason: string) {
    const res = await axiosClient.post(`/generated-questions/${id}/reject`, { reason });
    return res.data;
  },

  /** Thời kỳ của đồ thị tri thức, cho bộ lọc. */
  async periods(): Promise<{ id: string; name: string }[]> {
    const res = await axiosClient.get("/knowledge-graph/overview");
    const periods = res.data?.data?.periods ?? res.data?.periods ?? [];
    return periods.map((p: any) => ({ id: p.id, name: p.name ?? p.id }));
  },
};
