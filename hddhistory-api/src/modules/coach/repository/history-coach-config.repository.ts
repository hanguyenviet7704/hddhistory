import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { plainToInstance } from 'class-transformer';
import { Connection, Model } from 'mongoose';

import { UserMetaDto } from '@base/database/mongodb/abstract.dto';
import { IUserMeta } from '@base/database/mongodb/abstract.interface';
import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { ICoachConfig } from '../interface/coach.interface';
import {
  COACH_CONFIG_KEY,
  COACH_DEFAULT_DAILY_QUESTION_LIMIT,
  COACH_DEFAULT_ENABLED,
  HistoryCoachConfig,
} from '../schema/history-coach-config.schema';

const DEFAULT_CONFIG: Readonly<ICoachConfig> = Object.freeze({
  enabled: COACH_DEFAULT_ENABLED,
  model: null,
  dailyQuestionLimit: COACH_DEFAULT_DAILY_QUESTION_LIMIT,
});

@Injectable()
export class HistoryCoachConfigRepository extends AbstractRepository<HistoryCoachConfig> {
  constructor(
    @InjectModel(HistoryCoachConfig.name) model: Model<HistoryCoachConfig>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  /**
   * Cấu hình hiện hành. Chưa có bản ghi thì trả mặc định mà KHÔNG ghi gì —
   * `/coach/status` bị gọi mỗi lần app mở, không nên là một lệnh ghi.
   */
  async getConfig(): Promise<ICoachConfig> {
    const row = await this.model
      .findOne({ key: COACH_CONFIG_KEY })
      .lean<Partial<HistoryCoachConfig> | null>();

    return toConfig(row);
  }

  /** Ghi đè từng trường có trong `patch`; trường vắng giữ nguyên. */
  async upsertConfig(
    patch: Partial<ICoachConfig>,
    user?: IUserMeta,
  ): Promise<ICoachConfig> {
    const now = new Date();
    const cleanUser = user
      ? (plainToInstance(UserMetaDto, user, {
          excludeExtraneousValues: true,
        }) as unknown as IUserMeta)
      : undefined;

    // $set và $setOnInsert không được chạm cùng một đường dẫn, nên mặc định
    // chỉ điền cho những trường patch không nhắc tới.
    const setOnInsert: Record<string, unknown> = {
      key: COACH_CONFIG_KEY,
      createdAt: now,
    };
    for (const [field, value] of Object.entries(DEFAULT_CONFIG)) {
      if (!(field in patch)) setOnInsert[field] = value;
    }
    if (cleanUser) setOnInsert.createdBy = cleanUser;

    const row = await this.model
      .findOneAndUpdate(
        { key: COACH_CONFIG_KEY },
        {
          $set: {
            ...patch,
            updatedAt: now,
            ...(cleanUser ? { updatedBy: cleanUser } : {}),
          },
          $setOnInsert: setOnInsert,
        },
        { upsert: true, new: true },
      )
      .lean<Partial<HistoryCoachConfig> | null>();

    return toConfig(row);
  }
}

function toConfig(row: Partial<HistoryCoachConfig> | null): ICoachConfig {
  if (!row) return { ...DEFAULT_CONFIG };

  const limit = Number(row.dailyQuestionLimit);
  return {
    enabled:
      typeof row.enabled === 'boolean' ? row.enabled : DEFAULT_CONFIG.enabled,
    model:
      typeof row.model === 'string' && row.model.trim()
        ? row.model.trim()
        : null,
    dailyQuestionLimit:
      Number.isInteger(limit) && limit > 0
        ? limit
        : DEFAULT_CONFIG.dailyQuestionLimit,
  };
}
