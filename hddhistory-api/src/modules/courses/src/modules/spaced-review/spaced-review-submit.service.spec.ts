import { SpacedReviewScheduler } from './schema/spaced-review-log.schema';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';

const item = (keypointId: string) => ({
  _id: `id-${keypointId}`,
  keypointId,
  step: 1,
  reviewCount: 1,
  lapses: 0,
  dueAt: new Date(Date.now() - 1000),
  lastReviewedAt: new Date(Date.now() - 3 * 86_400_000),
});

const build = (scheduler: SpacedReviewScheduler, logFails = false) => {
  const items = {
    findDueByKeypointIds: jest.fn().mockResolvedValue([item('a'), item('b')]),
    applyReviews: jest.fn().mockResolvedValue(undefined),
    findNextDueAt: jest.fn().mockResolvedValue(new Date('2026-12-01')),
  };
  const logs = {
    insertRows: logFails
      ? jest.fn().mockRejectedValue(new Error('mongo down'))
      : jest.fn().mockResolvedValue(undefined),
  };
  const params = { findWeights: jest.fn().mockResolvedValue(null) };
  const config = {
    current: jest.fn().mockResolvedValue({ scheduler }),
    grsrParams: jest.fn().mockResolvedValue({ targetRetention: 0.9 }),
  };
  const grsr = { propagate: jest.fn().mockResolvedValue(3) };
  const request = { user: { id: 'u1' } };
  const service = new SpacedReviewSubmitService(
    items as any,
    logs as any,
    params as any,
    config as any,
    request as any,
    grsr as any,
  );

  return { service, items, logs, grsr };
};

const dto = {
  results: [
    { keypointId: 'a', correct: true, responseTimeMs: 3000 },
    { keypointId: 'a', correct: true, responseTimeMs: 5000 },
    { keypointId: 'b', correct: false },
  ],
};

describe('SpacedReviewSubmitService', () => {
  it('ghi log lỗi vẫn trả kết quả bình thường', async () => {
    const { service, items } = build(SpacedReviewScheduler.LEITNER, true);
    const res = await service.submit(dto as any);
    expect(res.updated).toBe(2);
    expect(items.applyReviews).toHaveBeenCalled();
  });

  it('log Leitner: mỗi keypoint một dòng, thời gian trung bình, không dự đoán', async () => {
    const { service, logs, items } = build(SpacedReviewScheduler.LEITNER);
    await service.submit(dto as any);
    const rows = logs.insertRows.mock.calls[0][0];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      userId: 'u1', keypointId: 'a', itemId: 'id-a', correct: true,
      responseTimeMs: 4000, scheduler: 'leitner', predictedRecall: null,
    });
    expect(rows[0].elapsedDays).toBeCloseTo(3, 2);
    expect(rows[1]).toMatchObject({ correct: false, responseTimeMs: null, rating: 1 });
    const updates = items.applyReviews.mock.calls[0][1];
    expect(updates[0].fsrs).toBeUndefined();
  });

  it('FSRS: cập nhật kèm trạng thái FSRS và có dự đoán (khởi tạo từ Leitner)', async () => {
    const { service, logs, items } = build(SpacedReviewScheduler.FSRS);
    await service.submit(dto as any);
    const updates = items.applyReviews.mock.calls[0][1];
    expect(updates[0].fsrs.fsrsStability).toBeGreaterThan(0);
    const rows = logs.insertRows.mock.calls[0][0];
    expect(rows[0].scheduler).toBe('fsrs');
    expect(rows[0].predictedRecall).toBeGreaterThan(0);
  });

  it('FSRS/Leitner: không lan truyền', async () => {
    const { service, grsr } = build(SpacedReviewScheduler.FSRS);
    const res = await service.submit(dto as any);
    expect(grsr.propagate).not.toHaveBeenCalled();
    expect(res).not.toHaveProperty('propagated');
  });

  it('GRSR: chấm như FSRS rồi lan truyền từ keypoint sai', async () => {
    const { service, logs, items, grsr } = build(SpacedReviewScheduler.GRSR);
    const res = await service.submit(dto as any);
    expect(items.applyReviews.mock.calls[0][1][0].fsrs).toBeDefined();
    expect(logs.insertRows.mock.calls[0][0][0].scheduler).toBe('grsr');
    expect(grsr.propagate).toHaveBeenCalledWith(
      expect.objectContaining({
        failedKeypointIds: ['b'],
        reviewedKeypointIds: ['a', 'b'],
      }),
    );
    expect(res.propagated).toBe(3);
  });
});
