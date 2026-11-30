import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { IUserMeta } from '@base/database/mongodb/abstract.interface';
import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { FSRS_MIN_REVIEWS_FOR_OPTIMIZE } from '../fsrs/fsrs.params';
import {
  SPACED_REVIEW_CONFIG_KEY,
  SpacedReviewConfig,
} from '../schema/spaced-review-config.schema';
import { SpacedReviewScheduler } from '../schema/spaced-review-log.schema';

@Injectable()
export class SpacedReviewConfigRepository extends AbstractRepository<SpacedReviewConfig> {
  protected readonly logger = new Logger(SpacedReviewConfigRepository.name);

  constructor(
    @InjectModel(SpacedReviewConfig.name) model: Model<SpacedReviewConfig>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  /** Singleton, tạo với mặc định ở lần đọc đầu (upsert, an toàn khi song song). */
  async findOrCreateDefault(): Promise<SpacedReviewConfig> {
    const now = new Date();

    return this.model
      .findOneAndUpdate(
        { configKey: SPACED_REVIEW_CONFIG_KEY },
        {
          $setOnInsert: {
            configKey: SPACED_REVIEW_CONFIG_KEY,
            scheduler: SpacedReviewScheduler.LEITNER,
            optimizeEnabled: false,
            minReviewsForOptimize: FSRS_MIN_REVIEWS_FOR_OPTIMIZE,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean();
  }

  async upsertConfig(
    patch: Partial<SpacedReviewConfig>,
    user?: IUserMeta,
  ): Promise<SpacedReviewConfig> {
    await this.findOrCreateDefault();

    return this.model
      .findOneAndUpdate(
        { configKey: SPACED_REVIEW_CONFIG_KEY },
        {
          $set: {
            ...patch,
            updatedAt: new Date(),
            ...(user ? { updatedBy: user } : {}),
          },
        },
        { new: true },
      )
      .lean();
  }
}
