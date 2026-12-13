import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';
import { ITranslation } from '@utils/interface/common.interface';

import { HistoryVideoStatus } from '../enum/history-video.enum';
import {
  IHistoryVideo,
  IHistoryVideoCaption,
  IHistoryVideoChapter,
} from '../interface/history-video.interface';

/**
 * Một tập "Dòng chảy lịch sử": video 8–10 phút gắn với một khoá (5 bài = 5
 * chương). Collection riêng, không đụng tới schema khoá/bài hiện có.
 */
@Schema({ collection: 'history_videos' })
export class HistoryVideo extends AbstractDocument implements IHistoryVideo {
  @Prop({ required: true, unique: true })
  episode: number;

  @Prop({ required: true, unique: true, trim: true })
  slug: string;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  title: ITranslation;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  description?: ITranslation;

  @Prop({ default: null })
  periodId?: string | null;

  @Prop({ default: null })
  years?: string | null;

  @Prop({ default: null, index: true })
  courseId?: string | null;

  @Prop({ type: [String], default: [] })
  keypointIds: string[];

  @Prop({ type: [String], default: [] })
  entityIds: string[];

  @Prop({ default: null })
  videoUrl?: string | null;

  @Prop({ default: null })
  thumbnailUrl?: string | null;

  @Prop({ default: 0 })
  durationSec: number;

  @Prop({ type: [SchemaTypes.Mixed], default: [] })
  chapters: IHistoryVideoChapter[];

  @Prop({ type: [SchemaTypes.Mixed], default: [] })
  captions: IHistoryVideoCaption[];

  @Prop({
    enum: HistoryVideoStatus,
    default: HistoryVideoStatus.DRAFT,
    index: true,
  })
  status: HistoryVideoStatus;
}

export const HistoryVideoSchema = SchemaFactory.createForClass(HistoryVideo);
