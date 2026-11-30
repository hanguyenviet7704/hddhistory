import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractDocument } from '@base/database/mongodb/abstract.schema';

/** Khoá của bản ghi cấu hình duy nhất. */
export const COACH_CONFIG_KEY = 'default';

export const COACH_DEFAULT_ENABLED = true;
export const COACH_DEFAULT_DAILY_QUESTION_LIMIT = 50;

// Không `timestamps: true`, cùng lý do với `streak-config.schema.ts`:
// AbstractDocument đã khai createdAt/updatedAt và repository tự đặt chúng; bật
// timestamps nữa thì upsert đụng hai lần vào `updatedAt` và chết 500.
@Schema({ collection: 'history_coach_configs' })
export class HistoryCoachConfig extends AbstractDocument {
  @Prop({ type: String, default: COACH_CONFIG_KEY, unique: true })
  key: string;

  @Prop({
    type: Boolean,
    default: COACH_DEFAULT_ENABLED,
    comment: 'Công tắc tổng — false thì mọi endpoint người học trừ /status trả 403',
  })
  enabled: boolean;

  @Prop({
    type: String,
    default: null,
    comment: 'Không còn dùng (coach trả lời bằng luật, không LLM); giữ cho admin/bản ghi cũ',
  })
  model: string | null;

  @Prop({
    type: Number,
    default: COACH_DEFAULT_DAILY_QUESTION_LIMIT,
    comment: 'Số câu hỏi tối đa mỗi người mỗi ngày (giờ Việt Nam)',
  })
  dailyQuestionLimit: number;
}

export const HistoryCoachConfigSchema =
  SchemaFactory.createForClass(HistoryCoachConfig);
