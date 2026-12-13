import { ExamAttemptMode, ExamAttemptStatus } from './enum/exam.enum';
import { ExamService } from './exam.service';

const MINUTE = 60_000;
const paper = { _id: 'p1', durationMinutes: 50, questions: [] };

const attempt = (mode: ExamAttemptMode, ageMinutes: number) => ({
  _id: 'old',
  userId: 'u1',
  paperId: 'p1',
  mode,
  status: ExamAttemptStatus.IN_PROGRESS,
  startedAt: new Date(Date.now() - ageMinutes * MINUTE),
  answers: [],
});

const build = (inProgress: ReturnType<typeof attempt> | null) => {
  const attempts = {
    findInProgress: jest.fn(async (_u: string, _p: string, mode: string) =>
      inProgress?.mode === mode ? inProgress : null,
    ),
    create: jest.fn(async (doc: object) => ({ _id: 'new', ...doc })),
    findOwned: jest.fn(async () => inProgress),
    markSubmitted: jest.fn(async () => ({
      ...inProgress,
      status: ExamAttemptStatus.SUBMITTED,
    })),
  };
  const papers = {
    findPublishedById: jest.fn(async () => paper),
    findLeanById: jest.fn(async () => paper),
  };
  const service = new ExamService(
    papers as any,
    attempts as any,
    { user: { id: 'u1' } } as any,
    { t: (key: string) => key } as any,
    { recordOutsideAnswers: jest.fn() } as any,
  );

  return { service, attempts };
};

describe('ExamService.start', () => {
  it('mở lại lượt thi dở còn giờ', async () => {
    const { service, attempts } = build(attempt(ExamAttemptMode.EXAM, 10));

    const view = await service.start('p1', { mode: ExamAttemptMode.EXAM });

    expect(view.attemptId).toBe('old');
    expect(attempts.create).not.toHaveBeenCalled();
    expect(attempts.markSubmitted).not.toHaveBeenCalled();
  });

  it('lượt thi quá giờ được chấm và đóng, rồi tạo lượt mới', async () => {
    const { service, attempts } = build(attempt(ExamAttemptMode.EXAM, 681));

    const view = await service.start('p1', { mode: ExamAttemptMode.EXAM });

    expect(attempts.markSubmitted).toHaveBeenCalledTimes(1);
    expect(view.attemptId).toBe('new');
    expect(view.deadline.getTime()).toBeGreaterThan(Date.now());
  });

  it('chọn luyện tập không nhận lại lượt thi dở', async () => {
    const { service, attempts } = build(attempt(ExamAttemptMode.EXAM, 681));

    const view = await service.start('p1', { mode: ExamAttemptMode.PRACTICE });

    expect(view.attemptId).toBe('new');
    expect(view.mode).toBe(ExamAttemptMode.PRACTICE);
    expect(view.deadline).toBeNull();
    expect(attempts.markSubmitted).not.toHaveBeenCalled();
  });

  it('lượt luyện tập dở không bao giờ quá giờ', async () => {
    const { service } = build(attempt(ExamAttemptMode.PRACTICE, 5000));

    const view = await service.start('p1', { mode: ExamAttemptMode.PRACTICE });

    expect(view.attemptId).toBe('old');
  });
});
