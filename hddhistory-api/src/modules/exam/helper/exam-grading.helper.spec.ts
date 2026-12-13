import { ExamQuestionType } from '../enum/exam.enum';
import { IExamPaper } from '../interface/exam.interface';
import {
  gradePaper,
  scoreTrueFalse,
  validateQuestions,
} from './exam-grading.helper';

const tf = (answers: boolean[]) => ({
  order: 2,
  type: ExamQuestionType.TRUE_FALSE,
  stem: 's',
  statements: answers.map((answer, i) => ({
    key: 'abcd'[i],
    text: 't',
    answer,
  })),
});

const paper = {
  questions: [
    {
      order: 1,
      type: ExamQuestionType.MCQ,
      stem: 's',
      options: [
        { key: 'A', text: 'x' },
        { key: 'B', text: 'y' },
      ],
      correctKey: 'B',
    },
    tf([true, true, false, false]),
  ],
} as unknown as IExamPaper;

describe('exam grading', () => {
  it('scores true/false by the number of correct statements', () => {
    const truth = [true, true, false, false];
    const q = tf(truth) as any;
    const pts = [0, 1, 2, 3, 4].map((n) => {
      const statements: Record<string, boolean> = {};
      truth.forEach((t, i) => {
        statements['abcd'[i]] = i < n ? t : !t;
      });
      return scoreTrueFalse(q, { order: 2, statements }).points;
    });
    expect(pts).toEqual([0, 0.1, 0.25, 0.5, 1]);
  });

  it('grades a full paper and lists wrong questions', () => {
    const g = gradePaper(paper, [
      { order: 1, choice: 'B' },
      { order: 2, statements: { a: true, b: true, c: false, d: true } },
    ]);
    expect(g.mcqScore).toBe(0.25);
    expect(g.trueFalseScore).toBe(0.5);
    expect(g.score).toBe(0.75);
    expect(g.wrongOrders).toEqual([2]);
  });

  it('treats unanswered questions as wrong', () => {
    const g = gradePaper(paper, []);
    expect(g.score).toBe(0);
    expect(g.wrongOrders).toEqual([1, 2]);
  });

  it('validates a correct key and 4 statements', () => {
    expect(validateQuestions(paper.questions)).toEqual([]);
    const bad = [{ ...paper.questions[0], correctKey: 'Z' }];
    expect(validateQuestions(bad)[0]).toContain('đáp án đúng');
  });
});
