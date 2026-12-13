/** Một cạnh của đường đi trên đồ thị tri thức. */
export interface IKgPathEdge {
  head: string;
  relation: string;
  tail: string;
}

/** Đường đi 1–2 bước + dữ kiện đã diễn đạt thành câu để đưa vào prompt. */
export interface IKgPath {
  edges: IKgPathEdge[];
  /** Mỗi cạnh một dòng: "Đầu (ngày) — nhãn quan hệ → Đuôi (ngày)". */
  facts: string[];
  /** Các thực thể trên đường đi, đã sắp xếp. */
  entityIds: string[];
  /** Thời kỳ chung nếu mọi cạnh đều chạm thời kỳ được lọc. */
  periodId?: string;
}

/** Câu hỏi LLM trả về, sau khi parse. */
export interface IQuestionDraft {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  usedFacts: number[];
}

export interface IQuestionValidation {
  /** Đúng định dạng và không vi phạm ràng buộc năm/thực thể. */
  passed: boolean;
  violations: string[];
  /** Không chặn duyệt, chỉ nhắc người duyệt (vd đáp án chưa kiểm chứng được). */
  warnings: string[];
}

/** Keypoint ứng viên để gắn câu hỏi (theo `Keypoint.entityIds`). */
export interface IKeypointCandidate {
  _id: string;
  entityIds: string[];
}

export interface IGenerateResult {
  requested: number;
  pathsFound: number;
  created: number;
  failedCalls: number;
  items: unknown[];
}

export interface IExportPathsResult {
  promptVersion: string;
  /** Seed thực sự đã dùng — gửi lại ở /import để dựng lại đúng các đường đi. */
  seed: number;
  paths: (IKgPath & { index: number; prompt: string })[];
}
