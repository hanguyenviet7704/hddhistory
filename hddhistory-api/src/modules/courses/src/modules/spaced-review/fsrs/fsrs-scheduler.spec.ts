import { Rating, State } from 'ts-fsrs';

import { fsrsReview, initFromLeitner, predictRecall } from './fsrs-scheduler';

const DAY_MS = 24 * 60 * 60 * 1000;
const start = new Date('2026-11-01T08:00:00.000Z');
const gapDays = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY_MS;

describe('fsrs scheduler', () => {
  it('ôn đúng liên tiếp → khoảng cách tăng dần', () => {
    let item: any = {};
    let now = start;
    const gaps: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const out = fsrsReview(item, Rating.Good, now);
      gaps.push(gapDays(now, out.dueAt));
      item = out.state;
      now = out.dueAt;
    }
    for (let i = 1; i < gaps.length; i += 1) {
      expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    }
  });

  it('Again sau chuỗi đúng → độ bền tụt, hẹn lại ngắn, tăng lapses', () => {
    let item: any = {};
    let now = start;
    for (let i = 0; i < 3; i += 1) {
      const out = fsrsReview(item, Rating.Good, now);
      item = out.state;
      now = out.dueAt;
    }
    const before = item.fsrsStability;
    const out = fsrsReview(item, Rating.Again, now);
    expect(out.state.fsrsStability).toBeLessThan(before / 2);
    expect(gapDays(now, out.dueAt)).toBeLessThanOrEqual(7);
    expect(out.state.fsrsLapses).toBe(item.fsrsLapses + 1);
  });

  it('không bao giờ hẹn sớm hơn 1 ngày', () => {
    const out = fsrsReview({}, Rating.Again, start);
    expect(gapDays(start, out.dueAt)).toBeGreaterThanOrEqual(1);
  });

  it('dự đoán nhớ tại hạn ≈ 0.9 (retention mục tiêu)', () => {
    const first = fsrsReview({}, Rating.Good, start);
    const second = fsrsReview(first.state, Rating.Good, first.dueAt);
    expect(second.predictedRecall).toBeGreaterThan(0.85);
    expect(second.predictedRecall).toBeLessThan(0.95);
  });

  describe('Leitner → FSRS', () => {
    it('chưa ôn lần nào → null (thẻ mới), không có dự đoán', () => {
      expect(initFromLeitner({ reviewCount: 0, step: 0 }, start)).toBeNull();
      expect(fsrsReview({ reviewCount: 0 }, Rating.Good, start).predictedRecall).toBeNull();
    });

    it('khởi tạo từ bậc, lapses và lần ôn gần nhất', () => {
      const last = new Date(start.getTime() - 7 * DAY_MS);
      const s = initFromLeitner(
        { step: 2, reviewCount: 4, lapses: 1, lastReviewedAt: last },
        start,
      );
      expect(s.fsrsStability).toBe(7);
      expect(s.fsrsDifficulty).toBeCloseTo(5.5);
      expect(s.fsrsState).toBe(State.Review);
      expect(s.fsrsReps).toBe(4);
      expect(s.fsrsLastReview).toEqual(last);
      // Đúng ngày đến hạn Leitner (7 ngày) → nhớ ≈ 0.9.
      expect(predictRecall(s, start)).toBeCloseTo(0.9, 1);
    });

    it('thiếu lastReviewedAt → lùi từ dueAt một khoảng bậc', () => {
      const s = initFromLeitner({ step: 1, reviewCount: 2, dueAt: start }, start);
      expect(gapDays(s.fsrsLastReview, start)).toBe(3);
    });

    it('lần ôn FSRS đầu tiên dùng lịch sử Leitner (có dự đoán)', () => {
      const last = new Date(start.getTime() - 14 * DAY_MS);
      const out = fsrsReview(
        { step: 3, reviewCount: 5, lapses: 0, lastReviewedAt: last },
        Rating.Good,
        start,
      );
      expect(out.predictedRecall).not.toBeNull();
      expect(gapDays(start, out.dueAt)).toBeGreaterThan(14);
    });
  });
});
