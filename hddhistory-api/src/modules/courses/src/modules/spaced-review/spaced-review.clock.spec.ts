import { Rating } from 'ts-fsrs';

import { fsrsReview, predictRecall } from './fsrs/fsrs-scheduler';
import {
  applyTestClock,
  dayMs,
  resolveDaySeconds,
} from './spaced-review.clock';
import { nextReview } from './spaced-review.schedule';

/** Câu vào lịch lúc `at` → hạn ôn đầu tiên (Leitner bậc 0). */
const firstReviewAt = (at: Date) => nextReview(0, false, at).dueAt;

const T = new Date('2026-11-29T08:00:00.000Z');
const ALLOWED = { SPACED_REVIEW_TEST_CLOCK_ALLOWED: 'true' };

const useDaySeconds = (value?: string) =>
  applyTestClock(
    value == null ? null : { enabled: true, daySeconds: Number(value) },
    ALLOWED,
  );

describe('spaced-review clock', () => {
  afterEach(() => useDaySeconds(undefined));

  it('mặc định một ngày là 86 400 s', () => {
    useDaySeconds(undefined);
    expect(dayMs()).toBe(86_400_000);
    expect(firstReviewAt(T).getTime() - T.getTime()).toBe(86_400_000);
  });

  it('chỉ nghe theo config khi env cho phép và không phải production', () => {
    const on = { enabled: true, daySeconds: 60 };
    expect(resolveDaySeconds(on, ALLOWED)).toBe(60);
    expect(resolveDaySeconds(on, {})).toBe(86_400);
    expect(resolveDaySeconds(on, { ...ALLOWED, NODE_ENV: 'production' })).toBe(
      86_400,
    );
    expect(resolveDaySeconds({ enabled: false, daySeconds: 60 }, ALLOWED)).toBe(
      86_400,
    );
    expect(resolveDaySeconds({ enabled: true, daySeconds: 1 }, ALLOWED)).toBe(
      86_400,
    );
  });

  describe('đồng hồ test 60 s', () => {
    beforeEach(() => useDaySeconds('60'));

    it('câu vào lịch lúc T đến hạn lúc T + 60 s', () => {
      expect(firstReviewAt(T).getTime() - T.getTime()).toBe(60_000);
    });

    it('Leitner 1/3/7/14/30 ngày thành phút', () => {
      let step = 0;
      const gaps: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        const next = nextReview(step, true, T);
        gaps.push((next.dueAt.getTime() - T.getTime()) / 60_000);
        step = next.step;
      }
      expect(gaps).toEqual([3, 7, 14, 30]);
    });

    it('ôn FSRS đúng: hạn ôn (phút) = khoảng ôn (ngày) của FSRS thật', () => {
      const history = {
        step: 2,
        reviewCount: 2,
        lapses: 0,
        lastReviewedAt: new Date(T.getTime() - 6 * 60_000),
      };
      const fast = fsrsReview(history, Rating.Good, T);
      const fastMinutes = (fast.dueAt.getTime() - T.getTime()) / 60_000;

      useDaySeconds(undefined);
      const real = fsrsReview(
        { ...history, lastReviewedAt: new Date(T.getTime() - 6 * 86_400_000) },
        Rating.Good,
        T,
      );
      const realDays = (real.dueAt.getTime() - T.getTime()) / 86_400_000;

      expect(realDays).toBeGreaterThan(1);
      expect(fastMinutes).toBeCloseTo(realDays, 6);
      expect(fast.predictedRecall).toBeCloseTo(
        real.predictedRecall as number,
        6,
      );
      expect(fast.state.fsrsLastReview.getTime()).toBe(T.getTime());
    });

    it('R và số ngày trôi qua theo thời gian đã co', () => {
      const state = {
        fsrsStability: 7,
        fsrsDifficulty: 5,
        fsrsState: 2,
        fsrsReps: 2,
        fsrsLapses: 0,
        fsrsLastReview: new Date(T.getTime() - 7 * 60_000),
      };
      const daysSince =
        (T.getTime() - state.fsrsLastReview.getTime()) / dayMs();
      expect(daysSince).toBeCloseTo(7, 9);
      expect(predictRecall(state, T)).toBeCloseTo(0.9, 2);
    });
  });
});
