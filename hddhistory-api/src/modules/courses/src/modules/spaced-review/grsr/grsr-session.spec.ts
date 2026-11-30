import { GrsrKernel } from './grsr-kernel';
import { DAY_MS, intervalDays, recallAt } from './grsr-memory';
import { buildSession } from './grsr-session';
import {
  GRSR_DEFAULT_PARAMS,
  GRSR_V1_PARAMS,
  GrsrSessionRule,
  resolveGrsrParams,
} from './grsr.params';

const now = new Date('2026-11-27T08:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * DAY_MS);
const item = (keypointId: string, s: number, lastDaysAgo: number) => ({
  keypointId,
  dueAt: days(-1),
  fsrsStability: s,
  fsrsDifficulty: 5,
  fsrsState: 2,
  fsrsReps: 3,
  fsrsLapses: 0,
  fsrsLastReview: days(-lastDaysAgo),
});
const kernel = new GrsrKernel(
  [{ head: 'a', type: 'led_to', tail: 'b' }],
  GRSR_DEFAULT_PARAMS.classWeights,
  0.5,
  2,
);

describe('FSRS-6 helpers', () => {
  it('R(S, S) = 0.9 và I(S) ≈ S khi R_target = 0.9', () => {
    expect(recallAt(10, 10)).toBeCloseTo(0.9, 10);
    expect(intervalDays(10, 0.9)).toBe(10);
    expect(intervalDays(0.01, 0.9)).toBe(1);
    expect(intervalDays(1e6, 0.9)).toBe(365);
  });
});

describe('buildSession', () => {
  const weak = item('weak', 2, 10);
  const strong = item('strong', 40, 10);
  const mid = item('mid', 8, 10);
  const base = {
    entitiesByKeypoint: new Map<string, string[]>(),
    kernel,
    secondsPerQuestion: 18,
    now,
  };
  const cand = (i: any, periodId: string | null = null) => ({ item: i, questionCount: 2, periodId });

  it('ngân sách: chỉ lấy vừa T_max, ưu tiên lợi ích/chi phí cao', () => {
    const out = buildSession({
      ...base,
      candidates: [cand(strong), cand(weak), cand(mid)],
      allItems: [weak, strong, mid],
      params: resolveGrsrParams({ ...GRSR_V1_PARAMS, budgetSeconds: 72 }),
    });
    expect(out.picks.map(p => p.keypointId)).toEqual(['weak', 'mid']);
    expect(out.usedSeconds).toBe(72);
    expect(out.budgetSeconds).toBe(72);
  });

  it('lợi ích dây chuyền > 0 khi keypoint nối với keypoint đang yếu', () => {
    const a = item('kA', 8, 10);
    const b = item('kB', 3, 4);
    const out = buildSession({
      ...base,
      entitiesByKeypoint: new Map([['kA', ['a']], ['kB', ['b']]]),
      candidates: [cand(a)],
      allItems: [a, b],
      params: resolveGrsrParams(GRSR_V1_PARAMS),
    });
    expect(out.picks[0].cascadeGain).toBeGreaterThan(0);
    expect(out.picks[0].ownGain).toBeGreaterThan(0);
  });

  it('β phạt thêm thời kỳ: cùng lợi ích thì giữ một thời kỳ', () => {
    const x = item('x', 8, 10);
    const y = item('y', 8, 10);
    const z = item('z', 8, 10);
    const out = buildSession({
      ...base,
      candidates: [cand(x, 'p1'), cand(y, 'p2'), cand(z, 'p1')],
      allItems: [x, y, z],
      params: resolveGrsrParams({ ...GRSR_V1_PARAMS, budgetSeconds: 72, beta: 0.5 }),
    });
    expect(out.picks.map(p => p.keypointId).sort()).toEqual(['x', 'z']);
  });

  it('due_first: lấy theo thứ tự ứng viên tới khi hết ngân sách', () => {
    const out = buildSession({
      ...base,
      candidates: [cand(strong), cand(weak), cand(mid)],
      allItems: [weak, strong, mid],
      params: resolveGrsrParams({ ...GRSR_V1_PARAMS, budgetSeconds: 72, sessionRule: GrsrSessionRule.DUE_FIRST }),
    });
    expect(out.picks.map(p => p.keypointId)).toEqual(['strong', 'weak']);
  });

  it('κ_max cũng giới hạn phần lợi ích dây chuyền', () => {
    const a = item('kA', 8, 10);
    const b = item('kB', 3, 4);
    const c = item('kC', 3, 4);
    const gain = (maxTargetsPerFailure: number) => buildSession({
      ...base,
      entitiesByKeypoint: new Map([['kA', ['a']], ['kB', ['b']], ['kC', ['b']]]),
      candidates: [cand(a)],
      allItems: [a, b, c],
      params: resolveGrsrParams({ ...GRSR_V1_PARAMS, maxTargetsPerFailure }),
    }).picks[0].cascadeGain;
    expect(gain(1)).toBeCloseTo(gain(0) / 2, 10);
  });
});
