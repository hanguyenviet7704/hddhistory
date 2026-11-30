import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { SpacedReviewPropagationLog } from '../schema/spaced-review-propagation-log.schema';

export type SpacedReviewPropagationLogRow = Omit<
  SpacedReviewPropagationLog,
  '_id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'
>;

@Injectable()
export class SpacedReviewPropagationLogRepository extends AbstractRepository<SpacedReviewPropagationLog> {
  protected readonly logger = new Logger(
    SpacedReviewPropagationLogRepository.name,
  );

  constructor(
    @InjectModel(SpacedReviewPropagationLog.name)
    model: Model<SpacedReviewPropagationLog>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async insertRows(rows: SpacedReviewPropagationLogRow[]): Promise<void> {
    if (!rows.length) return;
    await this.model.insertMany(rows, { ordered: false });
  }
}
