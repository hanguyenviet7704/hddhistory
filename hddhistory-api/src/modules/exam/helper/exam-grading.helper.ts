import { ExamQuestionType } from '../enum/exam.enum';
import {
  IExamAnswer,
  IExamPaper,
  IExamQuestion,
} from '../interface/exam.interface';

/** Points per question, following the Ministry's format (total 10). */
export const MCQ_POINTS = 0.25;
/** Index = number of correct statements (0..4). */
export const TRUE_FALSE_POINTS = [0, 0.1, 0.25, 0.5, 1];
export const MAX_SCORE = 10;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function scoreMcq(question: IExamQuestion, answer?: IExamAnswer) {
  const ok =
    !!answer?.choice &&
    answer.choice.toUpperCase() === question.correctKey?.toUpperCase();
  return { correct: ok, points: ok ? MCQ_POINTS : 0 };
}

export function scoreTrueFalse(question: IExamQuestion, answer?: IExamAnswer) {
  const statements = question.statements ?? [];
  const correctCount = statements.filter(
    (s) => answer?.statements?.[s.key] === s.answer,
  ).length;
  return {
    correctCount,
    correct: correctCount === statements.length,
    points: TRUE_FALSE_POINTS[Math.min(correctCount, 4)],
  };
}

export interface IQuestionResult {
  order: number;
  correct: boolean;
  points: number;
  /** True/false only: how many of the statements were right. */
  correctCount?: number;
}

export function gradePaper(paper: IExamPaper, answers: IExamAnswer[]) {
  const byOrder = new Map(answers.map((a) => [a.order, a]));
  const results: IQuestionResult[] = [];
  let mcqScore = 0;
  let trueFalseScore = 0;
  for (const q of paper.questions) {
    const a = byOrder.get(q.order);
    if (q.type === ExamQuestionType.MCQ) {
      const r = scoreMcq(q, a);
      mcqScore += r.points;
      results.push({ order: q.order, correct: r.correct, points: r.points });
    } else {
      const r = scoreTrueFalse(q, a);
      trueFalseScore += r.points;
      results.push({
        order: q.order,
        correct: r.correct,
        points: r.points,
        correctCount: r.correctCount,
      });
    }
  }
  return {
    results,
    mcqScore: round2(mcqScore),
    trueFalseScore: round2(trueFalseScore),
    score: round2(mcqScore + trueFalseScore),
    wrongOrders: results.filter((r) => !r.correct).map((r) => r.order),
  };
}

/** Returns a list of human-readable problems; empty means the paper is valid. */
export function validateQuestions(questions: IExamQuestion[]): string[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  for (const q of questions) {
    const tag = `Câu #${q.order}`;
    if (seen.has(q.order)) problems.push(`${tag}: trùng số thứ tự`);
    seen.add(q.order);
    if (q.type === ExamQuestionType.MCQ) {
      const keys = (q.options ?? []).map((o) => o.key);
      if (keys.length < 2) problems.push(`${tag}: thiếu phương án`);
      if (new Set(keys).size !== keys.length)
        problems.push(`${tag}: phương án trùng key`);
      if (!q.correctKey || !keys.includes(q.correctKey))
        problems.push(`${tag}: đáp án đúng không nằm trong các phương án`);
    } else if (q.type === ExamQuestionType.TRUE_FALSE) {
      const st = q.statements ?? [];
      if (st.length !== 4) problems.push(`${tag}: cần đúng 4 ý a, b, c, d`);
      if (st.some((s) => typeof s.answer !== 'boolean'))
        problems.push(`${tag}: mỗi ý phải có đáp án Đúng/Sai`);
    }
  }
  return problems;
}

/** The paper as a student sees it before submitting: no answers, no solutions. */
export function toTakeView(paper: IExamPaper & { _id?: unknown }) {
  const mcqCount = paper.questions.filter(
    (q) => q.type === ExamQuestionType.MCQ,
  ).length;
  return {
    id: String(paper._id),
    code: paper.code,
    title: paper.title,
    year: paper.year,
    durationMinutes: paper.durationMinutes,
    questions: paper.questions.map((q) => ({
      order: q.order,
      number: q.type === ExamQuestionType.MCQ ? q.order : q.order - mcqCount,
      type: q.type,
      stem: q.stem,
      passage: q.passage,
      passageSource: q.passageSource,
      options: q.options,
      statements: q.statements?.map((s) => ({ key: s.key, text: s.text })),
    })),
  };
}

/** A question with its solution and the student's answer, for the result screen. */
export function toSolutionView(
  paper: IExamPaper,
  answers: IExamAnswer[],
  results: IQuestionResult[],
) {
  const mcqCount = paper.questions.filter(
    (q) => q.type === ExamQuestionType.MCQ,
  ).length;
  const byOrder = new Map(answers.map((a) => [a.order, a]));
  const resByOrder = new Map(results.map((r) => [r.order, r]));
  return paper.questions.map((q) => {
    const a = byOrder.get(q.order);
    const r = resByOrder.get(q.order);
    return {
      order: q.order,
      number: q.type === ExamQuestionType.MCQ ? q.order : q.order - mcqCount,
      type: q.type,
      topic: q.topic,
      stem: q.stem,
      passage: q.passage,
      passageSource: q.passageSource,
      options: q.options,
      correctKey: q.correctKey,
      chosenKey: a?.choice ?? null,
      statements: q.statements?.map((s) => ({
        key: s.key,
        text: s.text,
        answer: s.answer,
        chosen: a?.statements?.[s.key] ?? null,
        correct: a?.statements?.[s.key] === s.answer,
        explanation: s.explanation,
      })),
      explanation: q.explanation,
      correct: r?.correct ?? false,
      points: r?.points ?? 0,
      correctCount: r?.correctCount,
    };
  });
}
