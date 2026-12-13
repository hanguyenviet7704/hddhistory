import { ratingFor } from './fsrs/fsrs-rating';
import { fsrsReview, IFsrsState, predictRecall } from './fsrs/fsrs-scheduler';
import { SpacedReviewLogRow } from './repository/spaced-review-log.repository';
import {
  SpacedReviewLogContext,
  SpacedReviewScheduler,
  usesFsrs,
} from './schema/spaced-review-log.schema';
import { dayMs } from './spaced-review.clock';
import { SpacedReviewQuestionSource } from './spaced-review.question-key';
import { nextReview } from './spaced-review.schedule';

type ItemLike = Record<string, any>;

export interface IReviewUpdate {
  questionKey: string;
  step: number;
  dueAt: Date;
  correct: boolean;
  fsrs?: IFsrsState;
}

export interface IPlannedReview {
  update: IReviewUpdate;
  log: SpacedReviewLogRow;
}

/** Dòng lịch mới cho một câu vừa được trả lời lần đầu (quy tắc 1). */
export interface INewQuestionRow extends Partial<IFsrsState> {
  userId: string;
  questionKey: string;
  source: SpacedReviewQuestionSource;
  keypointId?: string;
  lessonId?: string;
  courseId?: string;
  examPaperId?: string;
  step: number;
  dueAt: Date;
  lastReviewedAt: Date;
  reviewCount: number;
  lapses: number;
}

export interface IPlannedEntry {
  row: INewQuestionRow;
  log: SpacedReviewLogRow;
}

/** Một câu trả lời ngoài phiên ôn (bài học, luyện đề). */
export interface IOutsideAnswer {
  questionKey: string;
  correct: boolean;
  /**
   * Thời gian trả lời (ms) nếu nơi gọi có; chỉ dùng cho lần ôn đầu khi đúng
   * (Hard/Good/Easy). Bài học và luyện đề hiện không gửi → Good.
   */
  responseTimeMs?: number | null;
  keypointId?: string | null;
  lessonId?: string | null;
  courseId?: string | null;
  examPaperId?: string | null;
}

interface IPlanArgs {
  userId: string;
  scheduler: SpacedReviewScheduler;
  weights?: readonly number[] | null;
  now: Date;
  context: SpacedReviewLogContext;
}

const sourceOf = (context: SpacedReviewLogContext): SpacedReviewQuestionSource =>
  context === SpacedReviewLogContext.EXAM
    ? SpacedReviewQuestionSource.EXAM
    : SpacedReviewQuestionSource.LESSON;

/**
 * Tính lịch mới + dòng log cho MỘT câu đã có lịch, không chạm DB.
 *
 * Dưới FSRS, `step` Leitner vẫn được cập nhật song song để tắt FSRS (quay về
 * Leitner) không làm lịch nhảy lung tung.
 */
export const planReview = (
  args: IPlanArgs & {
    item: ItemLike;
    correct: boolean;
    responseTimeMs?: number | null;
  },
): IPlannedReview => {
  const { userId, item, correct, scheduler, now, context } = args;
  const weights = args.weights ?? undefined;
  const responseTimeMs = args.responseTimeMs ?? null;
  const rating = ratingFor(correct, responseTimeMs);
  const leitner = nextReview(item.step, correct, now);

  let update: IReviewUpdate = {
    questionKey: item.questionKey,
    correct,
    ...leitner,
  };
  let predictedRecall: number | null;

  if (usesFsrs(scheduler)) {
    const outcome = fsrsReview(item, rating, now, weights);
    update = { ...update, dueAt: outcome.dueAt, fsrs: outcome.state };
    predictedRecall = outcome.predictedRecall;
  } else {
    predictedRecall = predictRecall(item, now, weights);
  }

  const last = item.lastReviewedAt ? new Date(item.lastReviewedAt) : null;

  return {
    update,
    log: {
      userId,
      questionKey: item.questionKey,
      keypointId: item.keypointId ?? null,
      itemId: item._id ? String(item._id) : null,
      context,
      reviewedAt: now,
      correct,
      rating,
      responseTimeMs,
      elapsedDays: last ? (now.getTime() - last.getTime()) / dayMs() : null,
      scheduler,
      predictedRecall,
      previousDueAt: item.dueAt ? new Date(item.dueAt) : null,
      nextDueAt: update.dueAt,
    },
  };
};

/**
 * Quy tắc 1: lần ĐẦU TIÊN người học trả lời câu q (ở bất cứ đâu) → dòng lịch
 * mới, coi như lần ôn FSRS đầu tiên lúc `now` trên thẻ trống: đúng → Good
 * (hoặc Hard/Easy theo `responseTimeMs` nếu có, như `ratingFor`), sai → Again.
 * Hạn ôn không bao giờ sớm hơn một ngày lịch ôn (`fsrsReview` chặn bằng
 * `dayMs()`). Leitner: dù đúng hay sai, câu mới vào bậc 0 (ôn sau 1 ngày).
 * Lần trả lời này cũng được ghi log, là mốc đầu chuỗi ôn của câu.
 */
export const planEntry = (
  args: IPlanArgs & { answer: IOutsideAnswer },
): IPlannedEntry => {
  const { answer, context, now } = args;
  const blank = {
    questionKey: answer.questionKey,
    keypointId: answer.keypointId ?? null,
    step: 0,
    reviewCount: 0,
    lapses: 0,
  };
  const planned = planReview({
    ...args,
    item: blank,
    correct: answer.correct,
    responseTimeMs: answer.responseTimeMs ?? null,
  });
  // Leitner: câu mới luôn ở bậc 0, ôn sau 1 ngày — không nhảy bậc vì đúng.
  const entryStep = nextReview(0, false, now);
  const update = usesFsrs(args.scheduler)
    ? { ...planned.update, step: entryStep.step }
    : { ...planned.update, ...entryStep };
  const log = { ...planned.log, nextDueAt: update.dueAt };

  const row: INewQuestionRow = {
    userId: args.userId,
    questionKey: answer.questionKey,
    source: sourceOf(context),
    step: update.step,
    dueAt: update.dueAt,
    lastReviewedAt: now,
    reviewCount: 1,
    lapses: answer.correct ? 0 : 1,
    ...(update.fsrs ?? {}),
  };
  // Bỏ trống thì mongoose không ghi trường.
  if (answer.keypointId) row.keypointId = answer.keypointId;
  if (answer.lessonId) row.lessonId = answer.lessonId;
  if (answer.courseId) row.courseId = answer.courseId;
  if (answer.examPaperId) row.examPaperId = answer.examPaperId;

  return { row, log };
};

/**
 * Gộp các câu trả lời của một lần nộp theo câu: một câu xuất hiện nhiều lần thì
 * chỉ cần một lần sai là sai; thông tin hiển thị lấy từ lần đầu.
 */
export const mergeAnswersByQuestion = (
  answers: IOutsideAnswer[],
): Map<string, IOutsideAnswer> => {
  const byKey = new Map<string, IOutsideAnswer>();
  for (const answer of answers) {
    if (!answer?.questionKey) continue;
    const seen = byKey.get(answer.questionKey);
    byKey.set(
      answer.questionKey,
      seen ? { ...seen, correct: seen.correct && answer.correct } : answer,
    );
  }

  return byKey;
};

/**
 * Quy tắc 1 + 3 (ngoài phiên ôn):
 * - Câu chưa có lịch → dòng mới (`planEntry`), đúng hay sai đều vào lịch.
 * - Câu đã có lịch, trả lời SAI → một lần ôn Again (cập nhật trạng thái +
 *   log), dù câu chưa đến hạn.
 * - Câu đã có lịch, trả lời ĐÚNG → bỏ qua, để làm lại bài nhiều lần không
 *   thổi phồng độ bền.
 */
export const planOutsideAnswers = (
  args: IPlanArgs & {
    answers: IOutsideAnswer[];
    existing: ItemLike[];
  },
): { entries: IPlannedEntry[]; reviews: IPlannedReview[] } => {
  const existingByKey = new Map(
    args.existing.map(item => [String(item.questionKey), item]),
  );
  const entries: IPlannedEntry[] = [];
  const reviews: IPlannedReview[] = [];

  for (const answer of mergeAnswersByQuestion(args.answers).values()) {
    const item = existingByKey.get(answer.questionKey);
    if (!item) {
      entries.push(planEntry({ ...args, answer }));
    } else if (!answer.correct) {
      reviews.push(planReview({ ...args, item, correct: false }));
    }
  }

  return { entries, reviews };
};
