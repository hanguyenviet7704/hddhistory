import { SpacedReviewScheduler } from './schema/spaced-review-log.schema';
import { SpacedReviewPracticeService } from './spaced-review-practice.service';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';

const DAY_MS = 86_400_000;

const choice = (exerciseId: string, type = 'single_choice') => ({
  exerciseId,
  type,
  options: [
    { value: { vi: 'A' }, isCorrect: true },
    { value: { vi: 'B' }, isCorrect: false },
  ],
});

/** Learning items as the session reads them (published tag or working tree). */
const items = [
  {
    keypointId: 'kp1',
    questions: [
      choice('mcq1'),
      choice('mcq2', 'multiple_choice'),
      choice('drag1', 'drag_and_drop'),
    ],
  },
];

const located = new Map([
  ['mcq1', { keypointId: 'kp1', lessonId: 'l1', courseId: 'c1' }],
  ['mcq2', { keypointId: 'kp1', lessonId: 'l1', courseId: 'c1' }],
  ['drag1', { keypointId: 'kp1', lessonId: 'l1', courseId: 'c1' }],
  // Still in the working tree but gone from the published content.
  ['gone', { keypointId: 'kp1', lessonId: 'l1', courseId: 'c1' }],
]);

const build = (
  opts: { existing?: any[]; scheduler?: SpacedReviewScheduler } = {},
) => {
  const questions = {
    findByKeys: jest.fn().mockResolvedValue(opts.existing ?? []),
    insertNew: jest.fn().mockResolvedValue(undefined),
    applyReviews: jest.fn().mockResolvedValue(undefined),
  };
  const logs = { insertRows: jest.fn().mockResolvedValue(undefined) };
  const params = { findWeights: jest.fn().mockResolvedValue(null) };
  const config = {
    current: jest.fn().mockResolvedValue({
      scheduler: opts.scheduler ?? SpacedReviewScheduler.FSRS,
    }),
  };
  const request = { user: { id: 'u1' }, headers: {} };
  const submit = new SpacedReviewSubmitService(
    questions as any,
    logs as any,
    params as any,
    config as any,
    request as any,
  );
  const content = {
    locateExercises: jest.fn(async (ids: string[]) => {
      const out = new Map();
      for (const id of ids) if (located.has(id)) out.set(id, located.get(id));
      return out;
    }),
    getLearningItemsByKeypointIdsAcrossVersions: jest
      .fn()
      .mockResolvedValue(items),
  };
  const service = new SpacedReviewPracticeService(
    submit,
    content as any,
    request as any,
  );

  return { service, questions, logs, content };
};

const existingRow = (questionKey: string) => ({
  _id: `id-${questionKey}`,
  questionKey,
  keypointId: 'kp1',
  step: 2,
  reviewCount: 3,
  lapses: 0,
  dueAt: new Date(Date.now() + 5 * DAY_MS),
  lastReviewedAt: new Date(Date.now() - 2 * DAY_MS),
});

describe('SpacedReviewPracticeService.record (màn luyện tập)', () => {
  it('câu trắc nghiệm lần đầu → dòng mới (đúng → theo thời gian, sai → Again), context practice, có keypoint/bài/khoá', async () => {
    const { service, questions, logs } = build();
    const before = Date.now();
    const res = await service.record({
      results: [
        { questionKey: 'ex:mcq1', correct: true, responseTimeMs: 2000 },
        { questionKey: 'ex:mcq2', correct: false, responseTimeMs: 9000 },
      ],
    });

    expect(res).toEqual({ recorded: 2 });
    const rows = questions.insertNew.mock.calls[0][0];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      userId: 'u1',
      questionKey: 'ex:mcq1',
      source: 'lesson',
      keypointId: 'kp1',
      lessonId: 'l1',
      courseId: 'c1',
      reviewCount: 1,
      lapses: 0,
    });
    expect(rows[1]).toMatchObject({ questionKey: 'ex:mcq2', lapses: 1 });
    for (const row of rows) {
      expect(row.dueAt.getTime() - before).toBeGreaterThanOrEqual(DAY_MS - 50);
    }

    const [right, wrong] = logs.insertRows.mock.calls[0][0];
    // Đúng trong < 4 s → Easy (ratingFor), như lần ôn đầu của câu bài học.
    expect(right).toMatchObject({
      context: 'practice',
      correct: true,
      rating: 4,
      responseTimeMs: 2000,
    });
    expect(wrong).toMatchObject({
      context: 'practice',
      correct: false,
      rating: 1,
    });
  });

  it('khoá lạ, câu luyện đề, câu không phải trắc nghiệm, câu không còn → bỏ qua, không lỗi', async () => {
    const { service, questions, content } = build();
    const res = await service.record({
      results: [
        { questionKey: 'ex:drag1', correct: true },
        { questionKey: 'ex:gone', correct: false },
        { questionKey: 'ex:unknown', correct: false },
        { questionKey: 'exam:p1:3', correct: false },
        { questionKey: 'garbage', correct: false },
      ],
    });

    expect(res).toEqual({ recorded: 0 });
    expect(content.locateExercises).toHaveBeenCalledWith([
      'drag1',
      'gone',
      'unknown',
    ]);
    expect(questions.insertNew).not.toHaveBeenCalled();
  });

  it('không có khoá bài học nào → không tra nội dung', async () => {
    const { service, content } = build();
    const res = await service.record({
      results: [{ questionKey: 'exam:p1:3', correct: true }],
    });

    expect(res).toEqual({ recorded: 0 });
    expect(content.locateExercises).not.toHaveBeenCalled();
  });

  it('câu đã có lịch: sai → một lần ôn Again; đúng → không đổi gì', async () => {
    const { service, questions, logs } = build({
      existing: [existingRow('ex:mcq1'), existingRow('ex:mcq2')],
    });
    const res = await service.record({
      results: [
        { questionKey: 'ex:mcq1', correct: false, responseTimeMs: 5000 },
        { questionKey: 'ex:mcq2', correct: true, responseTimeMs: 5000 },
      ],
    });

    expect(res).toEqual({ recorded: 1 });
    expect(questions.insertNew).toHaveBeenCalledWith([]);
    const [, updates] = questions.applyReviews.mock.calls[0];
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      questionKey: 'ex:mcq1',
      correct: false,
      step: 0,
    });
    const [log] = logs.insertRows.mock.calls[0][0];
    expect(log).toMatchObject({
      questionKey: 'ex:mcq1',
      context: 'practice',
      rating: 1,
    });
  });

  it('cùng một câu gửi hai lần trong một request: một lần sai là sai', async () => {
    const { service, questions } = build();
    await service.record({
      results: [
        { questionKey: 'ex:mcq1', correct: true },
        { questionKey: 'ex:mcq1', correct: false },
      ],
    });

    const rows = questions.insertNew.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ questionKey: 'ex:mcq1', lapses: 1 });
  });
});
