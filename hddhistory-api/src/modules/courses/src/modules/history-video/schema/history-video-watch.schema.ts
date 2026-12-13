import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { IHistoryVideoWatch } from '../interface/history-video.interface';

/** Người dùng đã xem hết một tập (một dòng mỗi người mỗi tập). */
@Schema({ collection: 'history_video_watches' })
export class HistoryVideoWatch
  extends AbstractDocument
  implements IHistoryVideoWatch
{
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  videoId: string;

  @Prop({ type: Date, default: Date.now })
  watchedAt: Date;
}

export const HistoryVideoWatchSchema =
  SchemaFactory.createForClass(HistoryVideoWatch);
HistoryVideoWatchSchema.index({ userId: 1, videoId: 1 }, { unique: true });
