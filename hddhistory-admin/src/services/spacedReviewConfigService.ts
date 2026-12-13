import axiosClient from "./axiosClient";

export type SpacedReviewScheduler = "leitner" | "fsrs";

export interface SpacedReviewConfig {
  /** Lịch ôn đang dùng cho mọi người học. */
  scheduler: SpacedReviewScheduler;
  /** Job hằng đêm tối ưu trọng số FSRS riêng cho từng người. */
  optimizeEnabled: boolean;
  /** Số lần ôn đã ghi log tối thiểu để tối ưu cho một người. */
  minReviewsForOptimize: number;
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
