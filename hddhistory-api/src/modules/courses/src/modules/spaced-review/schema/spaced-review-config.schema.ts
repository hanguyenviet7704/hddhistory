import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

import { SpacedReviewScheduler } from './spaced-review-log.schema';
import { FSRS_MIN_REVIEWS_FOR_OPTIMIZE } from '../fsrs/fsrs.params';
import { IGrsrParams } from '../grsr/grsr.params';
import { ITestClock } from '../spaced-review.clock';

export const SPACED_REVIEW_CONFIG_KEY = 'default';

// Không `timestamps: true` — cùng lý do như streak-config.schema.ts.
@Schema({ collection: 'spaced_review_configs' })
export class SpacedReviewConfig extends AbstractDocument {
  @Prop({ type: String, default: SPACED_REVIEW_CONFIG_KEY, unique: true })
  configKey: string;

  /** "Lịch ôn: Leitner | FSRS | GRSR". Mặc định Leitner. */
  @Prop({
    type: String,
    enum: Object.values(SpacedReviewScheduler),
    default: SpacedReviewScheduler.LEITNER,
  })
  scheduler: SpacedReviewScheduler;

  /** Job tối ưu trọng số FSRS theo từng người. Mặc định tắt. */
  @Prop({ type: Boolean, default: false })
  optimizeEnabled: boolean;

  @Prop({ type: Number, default: FSRS_MIN_REVIEWS_FOR_OPTIMIZE })
  minReviewsForOptimize: number;

  /**
   * Tham số GRSR (tuỳ chọn, thêm sau). Thiếu trường nào → mặc định ở
   * `grsr.params.ts`; dòng config cũ không có trường này vẫn đọc được.
   */
  @Prop({ type: SchemaTypes.Mixed, default: undefined })
  grsr?: Partial<IGrsrParams>;

  /**
   * Đồng hồ test (chỉ local): 1 ngày lịch ôn = `daySeconds` giây. Mặc định
   * tắt; server chỉ nghe khi env cho phép (xem `spaced-review.clock.ts`).
   */
  @Prop({ type: SchemaTypes.Mixed, default: undefined })
  testClock?: ITestClock;
}

export const SpacedReviewConfigSchema =
  SchemaFactory.createForClass(SpacedReviewConfig);
