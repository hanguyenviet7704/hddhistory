import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { IFsrsState } from '../fsrs/fsrs-scheduler';
import { SpacedReviewQuestion } from '../schema/spaced-review-question.schema';

const DUPLICATE_KEY = 11000;

/** Cập nhật lịch của một câu sau một lần ôn. */
export interface IQuestionReviewUpdate {
  questionKey: string;
  step: number;
  dueAt: Date;
  correct: boolean;
  /** Trạng thái FSRS mới — chỉ có khi lần ôn chạy bằng FSRS. */
  fsrs?: IFsrsState;
}

/**
 * Lịch ôn theo câu (`spaced_review_questions`). Lịch cũ theo keypoint
 * (`spaced_review_items`) không còn được đọc hay ghi ở đâu.
 */
@Injectable()
export class SpacedReviewQuestionRepository extends AbstractRepository<SpacedReviewQuestion> {
  protected readonly logger = new Logger(SpacedReviewQuestionRepository.name);

  constructor(
    @InjectModel(SpacedReviewQuestion.name)
    model: Model<SpacedReviewQuestion>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  /** Dòng lịch của các câu này (đến hạn hay chưa). */
  async findByKeys(
    userId: string,
    questionKeys: string[],
  ): Promise<SpacedReviewQuestion[]> {
    if (!questionKeys.length) return [];

    return this.model
      .find({ userId, questionKey: { $in: questionKeys } })
      .lean() as unknown as Promise<SpacedReviewQuestion[]>;
  }

  /** Chỉ những câu đang đến hạn trong số này. */
  async findDueByKeys(
    userId: string,
    questionKeys: string[],
    now: Date,
  ): Promise<SpacedReviewQuestion[]> {
    if (!questionKeys.length) return [];

    return this.model
      .find({
        userId,
        questionKey: { $in: questionKeys },
        dueAt: { $lte: now },
      })
      .lean() as unknown as Promise<SpacedReviewQuestion[]>;
  }

  /** Câu đến hạn của người này, hạn sớm nhất trước. */
  async findDue(
    userId: string,
    now: Date,
    limit: number,
  ): Promise<SpacedReviewQuestion[]> {
    return this.model
      .find({ userId, dueAt: { $lte: now } })
      .sort({ dueAt: 1 })
      .limit(limit)
      .lean() as unknown as Promise<SpacedReviewQuestion[]>;
  }

  async countDue(userId: string, now: Date): Promise<number> {
    return this.model.countDocuments({ userId, dueAt: { $lte: now } });
  }

  async findNextDueAt(userId: string): Promise<Date | null> {
    const row = await this.model
      .findOne({ userId }, { dueAt: 1, _id: 0 })
      .sort({ dueAt: 1 })
      .lean<{ dueAt?: Date }>();

    return row?.dueAt ?? null;
  }

  /**
   * Thêm lịch cho các câu vừa được trả lời lần đầu. Hai lần nộp song song có thể cùng
   * thêm một câu — index unique chặn bản thứ hai, và lỗi trùng khoá đó là kết
   * quả đúng chứ không phải sự cố, nên nuốt đi.
   */
  async insertNew(rows: Partial<SpacedReviewQuestion>[]): Promise<void> {
    if (!rows.length) return;

    try {
      await this.model.insertMany(rows, { ordered: false });
    } catch (error: any) {
      const writeErrors: any[] = error?.writeErrors ?? [];
      const onlyDuplicates =
        error?.code === DUPLICATE_KEY ||
        (writeErrors.length > 0 &&
          writeErrors.every(
            item => (item?.code ?? item?.err?.code) === DUPLICATE_KEY,
          ));
      if (!onlyDuplicates) throw error;
    }
  }

  async applyReviews(
    userId: string,
    updates: IQuestionReviewUpdate[],
    now: Date,
  ): Promise<void> {
    if (!updates.length) return;

    await this.model.bulkWrite(
      updates.map(update => ({
        updateOne: {
          filter: { userId, questionKey: update.questionKey },
          update: {
            $set: {
              step: update.step,
              dueAt: update.dueAt,
              lastReviewedAt: now,
              ...(update.fsrs ?? {}),
            },
            $inc: { reviewCount: 1, lapses: update.correct ? 0 : 1 },
          },
        },
      })),
      { ordered: false },
    );
  }

  /** Gác câu không còn nội dung: chỉ lùi hạn, không đổi trạng thái nhớ. */
  async park(
    userId: string,
    questionKeys: string[],
    dueAt: Date,
    now: Date,
  ): Promise<void> {
    if (!questionKeys.length) return;

    await this.model.updateMany(
      { userId, questionKey: { $in: questionKeys } },
      { $set: { dueAt, parkedAt: now } },
    );
  }
}
