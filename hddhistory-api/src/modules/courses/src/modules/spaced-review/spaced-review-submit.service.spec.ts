import { SpacedReviewScheduler } from './schema/spaced-review-log.schema';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';

const DAY_MS = 86_400_000;

const item = (questionKey: string, extra: Record<string, any> = {}) => ({
  _id: `id-${questionKey}`,
  questionKey,
  keypointId: 'kp1',
  step: 1,
  reviewCount: 2,
  lapses: 1,
  dueAt: new Date(Date.now() - 1000),
  lastReviewedAt: new Date(Date.now() - 3 * DAY_MS),
  ...extra,
});

const build = (
  scheduler: SpacedReviewScheduler,
  opts: { logFails?: boolean; existing?: any[]; due?: any[] } = {},
) => {
  const questions = {
    findDueByKeys: jest
      .fn()
      .mockResolvedValue(opts.due ?? [item('ex:a'), item('ex:b')]),
    findByKeys: jest.fn().mockResolvedValue(opts.existing ?? []),
    insertNew: jest.fn().mockResolvedValue(undefined),
    applyReviews: jest.fn().mockResolvedValue(undefined),
    findNextDueAt: jest.fn().mockResolvedValue(new Date('2026-12-01')),
  };
  const logs = {
    insertRows: opts.logFails
      ? jest.fn().mockRejectedValue(new Error('mongo down'))
      : jest.fn().mockResolvedValue(undefined),
  };
  const params = { findWeights: jest.fn().mockResolvedValue(null) };
  const config = { current: jest.fn().mockResolvedValue({ scheduler }) };
  const request = { user: { id: 'u1' } };
  const service = new SpacedReviewSubmitService(
    questions as any,
    logs as any,
    params as any,
    config as any,
    request as any,
  );

  return { service, questions, logs };
};

const sessionDto = {
  results: [
    { questionKey: 'ex:a', correct: true, responseTimeMs: 3000 },
    { questionKey: 'ex:b', correct: false, responseTimeMs: 9000 },
  ],
};

describe('SpacedReviewSubmitService.submit (quy tắc 2: trong phiên)', () => {
  it('ghi log lỗi vẫn trả kết quả bình thường', async () => {
    const { service, questions } = build(SpacedReviewScheduler.LEITNER, {
      logFails: true,
    });
    const res = await service.submit(sessionDto as any);
    expect(res.updated).toBe(2);
    expect(questions.applyReviews).toHaveBeenCalled();
  });

  it('mỗi câu một lần ôn + một dòng log có questionKey; đúng nhanh → Easy, sai → Again', async () => {
    const { service, logs, questions } = build(SpacedReviewScheduler.FSRS);
    await service.submit(sessionDto as any);
    expect(questions.findDueByKeys).toHaveBeenCalledWith(
      'u1',
      ['ex:a', 'ex:b'],
      expect.any(Date),
    );
    const rows = logs.insertRows.mock.calls[0][0];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      userId: 'u1',
      questionKey: 'ex:a',
      keypointId: 'kp1',
      itemId: 'id-ex:a',
      context: 'session',
      correct: true,
      rating: 4,
      responseTimeMs: 3000,
      scheduler: 'fsrs',
    });
    expect(rows[0].elapsedDays).toBeCloseTo(3, 2);
    expect(rows[0].predictedRecall).toBeGreaterThan(0);
    expect(rows[1]).toMatchObject({ questionKey: 'ex:b', correct: false, rating: 1 });
    const updates = questions.applyReviews.mock.calls[0][1];
    expect(updates.map((u: any) => u.questionKey)).toEqual(['ex:a', 'ex:b']);
    expect(updates[0].fsrs.fsrsStability).toBeGreaterThan(0);
  });

  it('đúng: thời gian quyết định Hard/Good/Easy như ratingFor', async () => {
    const { service, logs } = build(SpacedReviewScheduler.FSRS, {
      due: [item('ex:slow'), item('ex:mid'), item('ex:none')],
    });
    await service.submit({
      results: [
        { questionKey: 'ex:slow', correct: true, responseTimeMs: 25_000 },
        { questionKey: 'ex:mid', correct: true, responseTimeMs: 10_000 },
        { questionKey: 'ex:none', correct: true },
      ],
    } as any);
    const ratings = logs.insertRows.mock.calls[0][0].map((r: any) => r.rating);
    expect(ratings).toEqual([2, 3, 3]);
  });

  it('câu gửi hai lần: một lần sai là sai', async () => {
    const { service, logs } = build(SpacedReviewScheduler.FSRS, {
      due: [item('ex:a')],
    });
    await service.submit({
      results: [
        { questionKey: 'ex:a', correct: true, responseTimeMs: 3000 },
        { questionKey: 'ex:a', correct: false, responseTimeMs: 5000 },
      ],
    } as any);
    const [row] = logs.insertRows.mock.calls[0][0];
    expect(row).toMatchObject({ correct: false, rating: 1, responseTimeMs: 4000 });
  });

  it('chỉ câu đang đến hạn bị dời (gửi lại không đẩy xa thêm)', async () => {
    const { service, questions } = build(SpacedReviewScheduler.FSRS, {
      due: [],
    });
    const res = await service.submit(sessionDto as any);
    expect(res.updated).toBe(0);
    expect(questions.applyReviews.mock.calls[0][1]).toEqual([]);
  });

  it('Leitner: bậc theo từng câu, không có trạng thái FSRS', async () => {
    const { service, questions } = build(SpacedReviewScheduler.LEITNER);
    await service.submit(sessionDto as any);
    const [a, b] = questions.applyReviews.mock.calls[0][1];
    expect(a).toMatchObject({ questionKey: 'ex:a', step: 2, correct: true });
    expect(a.fsrs).toBeUndefined();
    expect(b).toMatchObject({ questionKey: 'ex:b', step: 0, correct: false });
  });
});

describe('SpacedReviewSubmitService.recordOutsideAnswers (quy tắc 1 + 3)', () => {
  it('câu đúng lần đầu → dòng mới, ôn đầu Good, hạn ≥ 1 ngày, lapses 0, có log', async () => {
    const { service, questions, logs } = build(SpacedReviewScheduler.FSRS);
    const before = Date.now();
    const res = await service.recordOutsideAnswers('u1', 'lesson' as any, [
      { questionKey: 'ex:right', correct: true, keypointId: 'kp9' },
    ]);
    expect(res).toEqual({ created: 1, reviewed: 0 });
    const [row] = questions.insertNew.mock.calls[0][0];
    expect(row).toMatchObject({
      questionKey: 'ex:right',
      reviewCount: 1,
      lapses: 0,
      step: 0,
      fsrsReps: 1,
      fsrsLapses: 0,
    });
    expect(row.dueAt.getTime() - before).toBeGreaterThanOrEqual(DAY_MS - 50);
    const [log] = logs.insertRows.mock.calls[0][0];
    expect(log).toMatchObject({
      questionKey: 'ex:right',
      context: 'lesson',
      correct: true,
      rating: 3,
      responseTimeMs: null,
      nextDueAt: row.dueAt,
    });
  });

  it('lần đầu: đúng (Good) có độ bền lớn hơn và hạn xa hơn sai (Again)', async () => {
    const { service, questions } = build(SpacedReviewScheduler.FSRS);
    await service.recordOutsideAnswers('u1', 'exam' as any, [
      { questionKey: 'exam:p:1', correct: true, examPaperId: 'p' },
      { questionKey: 'exam:p:2', correct: false, examPaperId: 'p' },
    ]);
    const [good, again] = questions.insertNew.mock.calls[0][0];
    expect(good).toMatchObject({ source: 'exam', examPaperId: 'p' });
    expect(good.fsrsStability).toBeGreaterThan(again.fsrsStability);
    expect(good.dueAt.getTime()).toBeGreaterThan(again.dueAt.getTime());
  });

  it('Leitner: câu mới vào bậc 0, ôn sau 1 ngày dù đúng hay sai', async () => {
    const { service, questions } = build(SpacedReviewScheduler.LEITNER);
    const before = Date.now();
    await service.recordOutsideAnswers('u1', 'lesson' as any, [
      { questionKey: 'ex:r', correct: true },
      { questionKey: 'ex:w', correct: false },
    ]);
    const rows = questions.insertNew.mock.calls[0][0];
    for (const row of rows) {
      expect(row.step).toBe(0);
      expect(row.fsrsStability).toBeUndefined();
      const days = (row.dueAt.getTime() - before) / DAY_MS;
      expect(days).toBeGreaterThanOrEqual(0.999);
      expect(days).toBeLessThan(1.01);
    }
  });

  it('câu sai lần đầu → dòng mới, ôn đầu Again, hạn ≥ 1 ngày, có log', async () => {
    const { service, questions, logs } = build(SpacedReviewScheduler.FSRS);
    const before = Date.now();
    const res = await service.recordOutsideAnswers('u1', 'lesson' as any, [
      {
        questionKey: 'ex:new',
        correct: false,
        keypointId: 'kp9',
        lessonId: 'l9',
        courseId: 'c9',
      },
    ]);
    expect(res).toEqual({ created: 1, reviewed: 0 });
    const [row] = questions.insertNew.mock.calls[0][0];
    expect(row).toMatchObject({
      userId: 'u1',
      questionKey: 'ex:new',
      source: 'lesson',
      keypointId: 'kp9',
      lessonId: 'l9',
      courseId: 'c9',
      reviewCount: 1,
      lapses: 1,
      step: 0,
      fsrsReps: 1,
    });
    expect(row.fsrsStability).toBeGreaterThan(0);
    expect(row.dueAt.getTime() - before).toBeGreaterThanOrEqual(DAY_MS - 50);
    const [log] = logs.insertRows.mock.calls[0][0];
    expect(log).toMatchObject({
      questionKey: 'ex:new',
      context: 'lesson',
      correct: false,
      rating: 1,
      itemId: String(row._id),
      previousDueAt: null,
      elapsedDays: null,
      predictedRecall: null,
    });
    expect(questions.applyReviews.mock.calls[0][1]).toEqual([]);
  });

  it('câu sai đã có lịch → một lần ôn Again (kể cả chưa đến hạn), không tạo dòng mới', async () => {
    const notDue = item('ex:known', {
      dueAt: new Date(Date.now() + 5 * DAY_MS),
    });
    const { service, questions, logs } = build(SpacedReviewScheduler.FSRS, {
      existing: [notDue],
    });
    const res = await service.recordOutsideAnswers('u1', 'exam' as any, [
      { questionKey: 'ex:known', correct: false },
    ]);
    expect(res).toEqual({ created: 0, reviewed: 1 });
    expect(questions.insertNew.mock.calls[0][0]).toEqual([]);
    const [update] = questions.applyReviews.mock.calls[0][1];
    expect(update).toMatchObject({ questionKey: 'ex:known', correct: false });
    const [log] = logs.insertRows.mock.calls[0][0];
    expect(log).toMatchObject({ context: 'exam', rating: 1, itemId: 'id-ex:known' });
  });

  it('câu đã có lịch trả lời đúng ngoài phiên: không đổi lịch, không log', async () => {
    const { service, questions, logs } = build(SpacedReviewScheduler.FSRS, {
      existing: [item('ex:known')],
    });
    const res = await service.recordOutsideAnswers('u1', 'lesson' as any, [
      { questionKey: 'ex:known', correct: true },
    ]);
    expect(res).toEqual({ created: 0, reviewed: 0 });
    expect(questions.insertNew.mock.calls[0][0]).toEqual([]);
    expect(questions.applyReviews.mock.calls[0][1]).toEqual([]);
    expect(logs.insertRows.mock.calls[0][0]).toEqual([]);
  });

  it('không có câu nào → không chạm DB', async () => {
    const { service, questions } = build(SpacedReviewScheduler.FSRS);
    const res = await service.recordOutsideAnswers('u1', 'lesson' as any, []);
    expect(res).toEqual({ created: 0, reviewed: 0 });
    expect(questions.findByKeys).not.toHaveBeenCalled();
  });

  it('lỗi DB không làm hỏng lần nộp bài gọi nó', async () => {
    const { service, questions } = build(SpacedReviewScheduler.FSRS);
    questions.findByKeys.mockRejectedValue(new Error('mongo down'));
    await expect(
      service.recordOutsideAnswers('u1', 'lesson' as any, [
        { questionKey: 'ex:x', correct: false },
      ]),
    ).resolves.toEqual({ created: 0, reviewed: 0 });
  });
});
