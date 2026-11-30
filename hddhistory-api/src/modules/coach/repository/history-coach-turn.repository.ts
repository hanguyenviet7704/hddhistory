import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import {
  CoachLinkMethod,
  CoachTurnStatus,
} from '../enum/coach.enum';
import { ICoachFact } from '../interface/coach.interface';
import { HistoryCoachTurn } from '../schema/history-coach-turn.schema';

export interface CreateCoachTurnData {
  conversationId: Types.ObjectId | string;
  userId: string;
  question: string;
  linkMethod: CoachLinkMethod;
  seedEntityIds: string[];
  facts: ICoachFact[];
  citedFacts: number[];
  answer: string;
  status: CoachTurnStatus;
  followUpEntityIds: string[];
  suggestions: string[];
  validationErrors: string[];
  model: string | null;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface CoachTurnAdminFilter {
  status?: CoachTurnStatus;
  q?: string;
  page: number;
  limit: number;
}

/** Thoát ký tự đặc biệt để chuỗi người gõ khớp nguyên văn trong `$regex`. */
function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class HistoryCoachTurnRepository extends AbstractRepository<HistoryCoachTurn> {
  constructor(
    @InjectModel(HistoryCoachTurn.name) model: Model<HistoryCoachTurn>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async createTurn(data: CreateCoachTurnData): Promise<HistoryCoachTurn> {
    const now = new Date();

    return this.create({
      ...data,
      conversationId: new Types.ObjectId(String(data.conversationId)),
      userId: new Types.ObjectId(data.userId),
      createdAt: now,
      updatedAt: now,
    });
  }

  /** `limit` lượt mới nhất của cuộc trò chuyện, trả theo thứ tự cũ → mới. */
  async findLatestByConversation(
    conversationId: Types.ObjectId | string,
    limit: number,
  ): Promise<HistoryCoachTurn[]> {
    const rows = await this.model
      .find({ conversationId: new Types.ObjectId(String(conversationId)) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean<HistoryCoachTurn[]>();

    return rows.reverse();
  }

  async countByUserSince(userId: string, since: Date): Promise<number> {
    if (!Types.ObjectId.isValid(userId)) return 0;

    return this.model.countDocuments({
      userId: new Types.ObjectId(userId),
      createdAt: { $gte: since },
    });
  }

  /** Nhật ký cho admin, mới nhất trước. */
  async findPageForAdmin(
    filter: CoachTurnAdminFilter,
  ): Promise<{ items: HistoryCoachTurn[]; total: number }> {
    const where: FilterQuery<HistoryCoachTurn> = {};
    if (filter.status) where.status = filter.status;
    const q = filter.q?.trim();
    if (q) where.question = { $regex: escapeRegex(q), $options: 'i' };

    const [items, total] = await Promise.all([
      this.model
        .find(where)
        .sort({ createdAt: -1, _id: -1 })
        .skip((filter.page - 1) * filter.limit)
        .limit(filter.limit)
        .lean<HistoryCoachTurn[]>(),
      this.model.countDocuments(where),
    ]);

    return { items, total };
  }
}
