import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { HistoryVideoWatch } from '../schema/history-video-watch.schema';

@Injectable()
export class HistoryVideoWatchRepository extends AbstractRepository<HistoryVideoWatch> {
  protected readonly logger = new Logger(HistoryVideoWatchRepository.name);

  constructor(
    @InjectModel(HistoryVideoWatch.name) model: Model<HistoryVideoWatch>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async findVideoIds(userId: string): Promise<string[]> {
    const ids = await this.model.distinct('videoId', { userId });

    return ids.map(id => String(id));
  }

  /** Ghi (hoặc làm mới) lần xem hết gần nhất. */
  async markWatched(userId: string, videoId: string): Promise<void> {
    await this.model.updateOne(
      { userId, videoId },
      {
        $set: { watchedAt: new Date(), updatedAt: new Date() },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );
  }

  async deleteByVideo(videoId: string): Promise<void> {
    await this.model.deleteMany({ videoId });
  }
}
