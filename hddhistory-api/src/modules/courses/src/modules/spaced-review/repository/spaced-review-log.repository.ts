import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { SpacedReviewLog } from '../schema/spaced-review-log.schema';

export type SpacedReviewLogRow = Omit<
  SpacedReviewLog,
  '_id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'
>;

/** Chỉ log của lịch theo câu; dòng cũ theo keypoint không có `questionKey`. */
const QUESTION_LOGS = { questionKey: { $type: 'string' } };

@Injectable()
export class SpacedReviewLogRepository extends AbstractRepository<SpacedReviewLog> {
  protected readonly logger = new Logger(SpacedReviewLogRepository.name);

  constructor(
    @InjectModel(SpacedReviewLog.name) model: Model<SpacedReviewLog>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async insertRows(rows: SpacedReviewLogRow[]): Promise<void> {
    if (!rows.length) return;
    await this.model.insertMany(rows, { ordered: false });
  }

  /** userId có ít nhất `minReviews` dòng log theo câu. */
  async findUsersWithAtLeast(minReviews: number): Promise<string[]> {
    const rows = await this.model.aggregate<{ _id: string }>([
      { $match: QUESTION_LOGS },
      { $group: { _id: '$userId', n: { $sum: 1 } } },
      { $match: { n: { $gte: minReviews } } },
    ]);

    return rows.map(row => String(row._id));
  }

  /** `responseTimeMs` (ms/câu) gần nhất của một người, mới trước. */
  async findRecentResponseTimes(
    userId: string,
    limit: number,
  ): Promise<number[]> {
    const rows = await this.model
      .find(
        { userId, responseTimeMs: { $ne: null }, ...QUESTION_LOGS },
        { responseTimeMs: 1, _id: 0 },
      )
      .sort({ reviewedAt: -1 })
      .limit(limit)
      .lean<{ responseTimeMs: number | null }[]>();

    return rows
      .map(row => Number(row.responseTimeMs))
      .filter(ms => Number.isFinite(ms) && ms > 0);
  }

  /** Toàn bộ log theo câu của một người, cũ trước — đầu vào cho tối ưu trọng số. */
  async findByUser(
    userId: string,
  ): Promise<
    Pick<SpacedReviewLog, 'questionKey' | 'reviewedAt' | 'rating' | 'correct'>[]
  > {
    return this.model
      .find(
        { userId, ...QUESTION_LOGS },
        { questionKey: 1, reviewedAt: 1, rating: 1, correct: 1, _id: 0 },
      )
      .sort({ reviewedAt: 1 })
      .lean() as any;
  }
}
