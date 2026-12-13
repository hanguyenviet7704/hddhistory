import { buildTrainingItems, optimizeWeights } from './fsrs-optimizer';

const DAY_MS = 24 * 60 * 60 * 1000;
const start = new Date('2026-01-01T00:00:00.000Z').getTime();

// Mỗi câu: lần sai đầu tiên (vào lịch) rồi 5 lần ôn.
const syntheticLogs = (questions: number) => {
  const rows: any[] = [];
  for (let q = 0; q < questions; q += 1) {
    let t = start;
    rows.push({ questionKey: `ex:q${q}`, reviewedAt: new Date(t), correct: false });
    let gap = 1;
    for (let i = 0; i < 5; i += 1) {
      t += gap * DAY_MS;
      const correct = (q + i) % 7 !== 0;
      rows.push({ questionKey: `ex:q${q}`, reviewedAt: new Date(t), correct });
      gap = correct ? Math.round(gap * 2.5) : 1;
    }
  }

  return rows;
};

describe('fsrs optimizer', () => {
  it('mỗi lần ôn có deltaT > 0 thành một mẫu (tiền tố lịch sử), mở đầu bằng lần sai', () => {
    const items = buildTrainingItems(syntheticLogs(3));
    expect(items).toHaveLength(15);
    expect(items[0]).toHaveLength(2);
    expect(items[0][0]).toEqual({ rating: 1, deltaT: 0 });
    expect(items[4]).toHaveLength(6);
  });

  it('bỏ qua log cũ theo keypoint (không có questionKey)', () => {
    const items = buildTrainingItems([
      { reviewedAt: new Date(start), correct: true },
      { reviewedAt: new Date(start + 3 * DAY_MS), correct: true },
    ] as any);
    expect(items).toEqual([]);
  });

  it('chuyển đúng mẫu cho hàm tối ưu (fsrs-rs thật: xem scripts/fsrs-optimizer-smoke.ts)', async () => {
    const compute = jest.fn().mockResolvedValue(new Array(21).fill(1));
    const weights = await optimizeWeights(syntheticLogs(2), compute);
    expect(weights).toHaveLength(21);
    expect(compute.mock.calls[0][0]).toHaveLength(10);
    expect(compute.mock.calls[0][0][0]).toEqual([
      { rating: 1, deltaT: 0 },
      { rating: 1, deltaT: 1 },
    ]);
  });
});
