import { GrsrKernel } from './grsr-kernel';
import { DAY_MS, intervalDays } from './grsr-memory';
import { propagateFailures } from './grsr-propagation';
import {
  GRSR_DEFAULT_PARAMS,
  GRSR_V1_PARAMS,
  resolveGrsrParams,
} from './grsr.params';

const now = new Date('2026-11-27T08:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * DAY_MS);
const kernel = new GrsrKernel(
  [
    { head: 'a', type: 'led_to', tail: 'b' },
    { head: 'b', type: 'resulted_in', tail: 'c' },
  ],
  GRSR_DEFAULT_PARAMS.classWeights,
  0.5,
  2,
);
const fsrs = (s: number, lastDaysAgo: number) => ({
  fsrsStability: s,
  fsrsDifficulty: 5,
  fsrsState: 2,
  fsrsReps: 3,
  fsrsLapses: 0,
  fsrsLastReview: days(-lastDaysAgo),
});
const entities = new Map<string, string[]>([
  ['kA', ['a']], ['kB', ['b']], ['kC', ['c']], ['kD', ['a', 'x']],
  ['kN', ['b']], ['kR', ['b']], ['kO', ['b']], ['kE', []],
]);
const items = [
  { keypointId: 'kA', dueAt: days(-1), ...fsrs(10, 5) },
  { keypointId: 'kB', dueAt: days(20), ...fsrs(30, 2) },
  { keypointId: 'kC', dueAt: days(20), ...fsrs(30, 2) },
  { keypointId: 'kD', dueAt: days(20), ...fsrs(30, 2) },
  // Chưa ôn lần nào → bỏ qua.
  { keypointId: 'kN', dueAt: days(1), reviewCount: 0 },
  // Đã chấm trong lần nộp này → bỏ qua.
  { keypointId: 'kR', dueAt: days(20), ...fsrs(30, 2) },
  // Đã quá hạn → giữ hạn cũ (không bao giờ lùi).
  { keypointId: 'kO', dueAt: days(-3), ...fsrs(4, 10) },
  { keypointId: 'kE', dueAt: days(20), ...fsrs(30, 2) },
];
const run = (failed: string[], params = resolveGrsrParams(GRSR_V1_PARAMS)) =>
  propagateFailures({
    failedKeypointIds: failed,
    reviewedKeypointIds: new Set([...failed, 'kR']),
    items,
    entitiesByKeypoint: entities,
    kernel,
    params,
    now,
  });

describe('propagateFailures', () => {
  const changes = run(['kA']);
  const byId = new Map(changes.map(c => [c.keypointId, c]));

  it('chỉ chạm keypoint liên quan, có trạng thái, chưa chấm', () => {
    expect([...byId.keys()].sort()).toEqual(['kB', 'kC', 'kD', 'kO']);
  });

  it('1 bước: S ← S(1 − α·γ·Â), hạn = min(hạn cũ, last + I(S\'))', () => {
    const b = byId.get('kB')!;
    const delta = 0.5 / Math.sqrt(2);
    expect(b.appliedDelta).toBeCloseTo(delta, 10);
    expect(b.stabilityAfter).toBeCloseTo(30 * (1 - delta), 10);
    const due = days(-2).getTime() + intervalDays(b.stabilityAfter, 0.9) * DAY_MS;
    expect(b.dueAfter.getTime()).toBe(Math.min(days(20).getTime(), due));
    expect(b.link).toMatchObject({ sourceKeypointId: 'kA', path: ['a', 'b'], hops: 1 });
  });

  it('2 bước ghi đường [a, b, c]; chung thực thể dùng sharedEntityWeight', () => {
    expect(byId.get('kC')!.link.path).toEqual(['a', 'b', 'c']);
    expect(byId.get('kC')!.appliedDelta).toBeCloseTo(0.125, 10);
    expect(byId.get('kD')!.link).toMatchObject({ hops: 0, relationClass: 'shared_entity' });
    // m_a = 2 (kD + nguồn kA) → 0.5 / √2.
    expect(byId.get('kD')!.appliedDelta).toBeCloseTo(0.5 / Math.sqrt(2), 10);
  });

  it('không bao giờ lùi hạn đã quá', () => {
    expect(byId.get('kO')!.dueAfter).toEqual(days(-3));
  });

  it('nhiều keypoint sai cộng dồn, kẹp ở ρ_max', () => {
    const both = run(['kA', 'kC']);
    const b = both.find(c => c.keypointId === 'kB')!;
    expect(b.sourceCount).toBe(2);
    expect(b.deltaS).toBeCloseTo(2 * (0.5 / Math.sqrt(2)), 10);
    expect(b.appliedDelta).toBe(0.5);
  });

  it('α = 0 → không thay đổi; thay đổi < 1% bị bỏ', () => {
    expect(run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, alpha: 0 }))).toHaveLength(0);
    const tiny = run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, alpha: 0.05 }));
    expect(tiny.map(c => c.keypointId)).not.toContain('kC');
  });

  it('κ_max giữ các đích mạnh nhất; ε cấu hình được', () => {
    const capped = run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, maxTargetsPerFailure: 3 }));
    expect(capped.map(c => c.keypointId).sort()).toEqual(['kB', 'kD', 'kO']);
    expect(run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, maxTargetsPerFailure: 0 }))).toHaveLength(4);
    expect(run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, minDelta: 0.2 })).map(c => c.keypointId))
      .not.toContain('kC');
    expect(run(['kA'], resolveGrsrParams({ ...GRSR_V1_PARAMS, minDelta: 0.4 }))).toHaveLength(0);
  });
});
