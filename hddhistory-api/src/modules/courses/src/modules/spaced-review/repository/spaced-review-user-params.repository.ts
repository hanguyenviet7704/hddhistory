import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { SpacedReviewUserParams } from '../schema/spaced-review-user-params.schema';

@Injectable()
export class SpacedReviewUserParamsRepository extends AbstractRepository<SpacedReviewUserParams> {
  protected readonly logger = new Logger(SpacedReviewUserParamsRepository.name);

  constructor(
    @InjectModel(SpacedReviewUserParams.name)
    model: Model<SpacedReviewUserParams>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  /** Trọng số riêng của người này; chưa có → null (dùng mặc định). */
  async findWeights(userId: string): Promise<number[] | null> {
    const row = await this.model
      .findOne({ userId }, { weights: 1, _id: 0 })
      .lean<{ weights?: number[] }>();

    return row?.weights?.length ? row.weights : null;
  }

  async upsertResult(
    userId: string,
    patch: Partial<
      Pick<
        SpacedReviewUserParams,
        'weights' | 'reviewCount' | 'correctRate' | 'fittedAt' | 'error'
      >
    >,
  ): Promise<void> {
    const now = new Date();
    await this.model.updateOne(
      { userId },
      {
        $set: { ...patch, updatedAt: now },
        $setOnInsert: { userId, createdAt: now },
      },
      { upsert: true },
    );
  }
}
