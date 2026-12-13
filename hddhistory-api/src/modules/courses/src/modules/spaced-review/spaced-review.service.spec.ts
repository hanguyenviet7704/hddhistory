import { SpacedReviewService } from './spaced-review.service';
import { MAX_QUESTIONS_PER_SESSION } from './spaced-review.session';

const DAY_MS = 86_400_000;
const now = Date.now();

const choice = (exerciseId: string) => ({
  exerciseId,
  type: 'single_choice',
  document: [{ id: 1, type: 'text', data: { content: { vi: exerciseId } } }],
  options: [
    { value: { vi: 'A' }, isCorrect: true },
    { value: { vi: 'B' }, isCorrect: false },
  ],
});

/** Dòng lịch đến hạn, hạn sớm nhất trước (repository đã xếp). */
const row = (questionKey: string, minutesAgo: number, keypointId = 'kp1') => ({
  _id: `id-${questionKey}`,
  questionKey,
  keypointId,
  lessonId: 'l1',
  courseId: 'c1',
  dueAt: new Date(now - minutesAgo * 60_000),
});

const build = (due: any[], items: any[], papers: any[] = []) => {
  const questions = {
    findDue: jest.fn().mockResolvedValue(due),
    countDue: jest.fn().mockResolvedValue(due.length),
    findNextDueAt: jest.fn().mockResolvedValue(null),
    park: jest.fn().mockResolvedValue(undefined),
  };
  const exams = {
    findQuestionsByIds: jest.fn().mockResolvedValue(papers),
  };
  const content = {
    getLearningItemsByKeypointIdsAcrossVersions: jest
      .fn()
      .mockResolvedValue(items),
    getKeypointBriefsAcrossVersions: jest
      .fn()
      .mockResolvedValue([{ _id: 'kp1', title: { vi: 'Ý chính 1' } }]),
  };
  const request = { user: { id: 'u1' }, headers: {} };
  const config = { current: jest.fn().mockResolvedValue({}) };
  const service = new SpacedReviewService(
    questions as any,
    exams as any,
    content as any,
    request as any,
    config as any,
  );

  return { service, questions, exams };
};

describe('SpacedReviewService.getToday (quy tắc 4)', () => {
  it('phiên = tối đa 10 câu đến hạn sớm nhất, giữ thứ tự hạn', async () => {
    const keys = Array.from({ length: 14 }, (_, i) => `q${i}`);
    const due = keys.map((k, i) => row(`ex:${k}`, 100 - i));
    const { service, questions } = build(due, [
      { type: 'exercise', keypointId: 'kp1', questions: keys.map(choice) },
    ]);

    const res = await service.getToday();

    expect(MAX_QUESTIONS_PER_SESSION).toBe(10);
    expect(res.questions).toHaveLength(10);
    expect(res.questions.map(q => q.questionKey)).toEqual(
      keys.slice(0, 10).map(k => `ex:${k}`),
    );
    expect(res.questions[0]).toMatchObject({
      source: 'lesson',
      keypointId: 'kp1',
      title: { vi: 'Ý chính 1' },
      question: { exerciseId: 'q0', type: 'single_choice' },
    });
    expect(res.estimatedSeconds).toBe(180);
    expect(res.dueCount).toBe(14);
    expect(questions.park.mock.calls[0][1]).toEqual([]);
  });

  it('câu không còn nội dung bị gác (lùi hạn 30 ngày) và không vào phiên', async () => {
    const due = [
      row('ex:gone', 30),
      row('ex:dragdrop', 20),
      row('ex:ok', 10),
      row('exam:6650f1c2a1b2c3d4e5f60718:99', 5),
    ];
    const items = [
      {
        type: 'exercise',
        keypointId: 'kp1',
        questions: [
          choice('ok'),
          { ...choice('dragdrop'), type: 'drag_drop' },
        ],
      },
    ];
    const papers = [
      {
        _id: '6650f1c2a1b2c3d4e5f60718',
        title: 'Đề 1',
        questions: [{ order: 1, type: 'mcq', stem: 's', options: [] }],
      },
    ];
    const { service, questions } = build(due, items, papers);

    const res = await service.getToday();

    expect(res.questions.map(q => q.questionKey)).toEqual(['ex:ok']);
    const [, parked, until] = questions.park.mock.calls[0];
    expect(parked).toEqual([
      'ex:gone',
      'ex:dragdrop',
      'exam:6650f1c2a1b2c3d4e5f60718:99',
    ]);
    expect((until as Date).getTime() - Date.now()).toBeGreaterThan(29 * DAY_MS);
  });

  it('câu luyện đề → single_choice với đáp án đúng theo correctKey', async () => {
    const paperId = '6650f1c2a1b2c3d4e5f60718';
    const papers = [
      {
        _id: paperId,
        title: 'Đề 1',
        questions: [
          {
            order: 3,
            type: 'mcq',
            stem: 'Năm nào?',
            options: [
              { key: 'A', text: '1945' },
              { key: 'B', text: '1954' },
            ],
            correctKey: 'B',
            explanation: 'Vì…',
          },
        ],
      },
    ];
    const { service } = build([row(`exam:${paperId}:3`, 5, '')], [], papers);

    const res = await service.getToday();

    expect(res.questions).toHaveLength(1);
    expect(res.questions[0]).toMatchObject({
      source: 'exam',
      examPaperId: paperId,
      title: { vi: 'Đề 1' },
      question: {
        type: 'single_choice',
        exerciseId: `exam:${paperId}:3`,
        options: [
          { value: { vi: 'A. 1945' }, isCorrect: false },
          { value: { vi: 'B. 1954' }, isCorrect: true },
        ],
        explanation: { vi: 'Vì…' },
      },
    });
  });

  it('không có gì đến hạn → báo hạn gần nhất', async () => {
    const { service, questions } = build([], []);
    questions.findNextDueAt.mockResolvedValue(new Date('2026-12-24'));
    const res = await service.getToday();
    expect(res).toEqual({
      dueCount: 0,
      questions: [],
      estimatedSeconds: 0,
      nextDueAt: new Date('2026-12-24'),
    });
  });
});
