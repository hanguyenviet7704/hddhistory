import axiosClient from "./axiosClient";

export type SpacedReviewScheduler = "leitner" | "fsrs" | "grsr";

/** Lớp quan hệ của đồ thị tri thức — mỗi lớp một trọng số W_c. */
export type GrsrRelationClass =
  | "prerequisite"
  | "causal"
  | "part_whole"
  | "temporal"
  | "participation"
  | "kinship"
  | "place"
  | "other";

/** Quy tắc chọn phiên: tối ưu lợi ích, hoặc theo thứ tự đến hạn. */
export type GrsrSessionRule = "gain" | "due_first";

/** Tham số lịch GRSR (FSRS-6 + lan truyền trên đồ thị + phiên theo ngân sách). */
export interface GrsrParams {
  /** α — cường độ lan truyền khi trả lời sai. */
  alpha: number;
  /** γ — suy giảm theo mỗi bước trên đồ thị. */
  gamma: number;
  /** k — số bước tối đa (1 hoặc 2). */
  hops: number;
  /** ρ_max — phần độ bền tối đa bị trừ trong một lần nộp. */
  rhoMax: number;
  classWeights: Record<GrsrRelationClass, number>;
  /** Trọng số khi hai keypoint nhắc cùng một thực thể. */
  sharedEntityWeight: number;
  /** β — phạt mỗi thời kỳ lịch sử thêm vào phiên. */
  beta: number;
  /** T_max — ngân sách thời gian phiên (giây), 180–420. */
  budgetSeconds: number;
  /** R_target — xác suất nhớ mục tiêu khi đến hạn. */
  targetRetention: number;
  /** Giây/câu; null → tự lấy trung vị thời gian trả lời đã ghi. */
  secondsPerQuestion: number | null;
  /** Δt — tầm nhìn (ngày) khi ước lượng lợi ích. */
  horizonDays: number;
  /** κ_max — số keypoint tối đa một lần sai đẩy; 0 = không giới hạn. */
  maxTargetsPerFailure: number;
  /** ε — phần trừ độ bền tối thiểu mới ghi. */
  minDelta: number;
  sessionRule: GrsrSessionRule;
}

export interface SpacedReviewConfig {
  /** Lịch ôn đang dùng cho mọi người học. */
  scheduler: SpacedReviewScheduler;
  /** Job hằng đêm tối ưu trọng số FSRS riêng cho từng người. */
  optimizeEnabled: boolean;
  /** Số lần ôn đã ghi log tối thiểu để tối ưu cho một người. */
  minReviewsForOptimize: number;
  /** Máy chủ luôn trả đủ trường (đã ghép mặc định). */
  grsr: GrsrParams;
  /** Đồng hồ test (chỉ local): 1 ngày lịch ôn = daySeconds giây. */
  testClock: SpacedReviewTestClock;
}

export interface SpacedReviewTestClock {
  enabled: boolean;
  /** Số giây của một ngày lịch ôn khi bật (10–86400, mặc định 60). */
  daySeconds: number;
}

export const spacedReviewConfigService = {
  async get() {
    const res = await axiosClient.get("/spaced-review-config");
    return res.data;
  },

  async update(payload: Partial<SpacedReviewConfig>) {
    const res = await axiosClient.put("/spaced-review-config", payload);
    return res.data;
  },
};
