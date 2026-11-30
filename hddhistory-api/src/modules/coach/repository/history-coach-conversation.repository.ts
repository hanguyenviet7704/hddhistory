import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { CoachContextKind } from '../enum/coach.enum';
import { HistoryCoachConversation } from '../schema/history-coach-conversation.schema';

export interface CreateCoachConversationData {
  userId: string;
  contextKind: CoachContextKind;
  entityId?: string;
  keypointId?: string;
  title: string | null;
  contextEntityIds: string[];
}

@Injectable()
export class HistoryCoachConversationRepository extends AbstractRepository<HistoryCoachConversation> {
  constructor(
    @InjectModel(HistoryCoachConversation.name)
    model: Model<HistoryCoachConversation>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async createConversation(
    data: CreateCoachConversationData,
  ): Promise<HistoryCoachConversation> {
    const now = new Date();

    return this.create({
      userId: new Types.ObjectId(data.userId),
      contextKind: data.contextKind,
      ...(data.entityId ? { entityId: data.entityId } : {}),
      ...(data.keypointId ? { keypointId: data.keypointId } : {}),
      title: data.title,
      contextEntityIds: data.contextEntityIds,
      lastEntityIds: [],
      turnCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Cuộc trò chuyện của đúng người này. Id hỏng, không tồn tại hay của người
   * khác đều ra null — người gọi không được phân biệt được ba trường hợp đó.
   */
  async findOwned(
    id: string,
    userId: string,
  ): Promise<HistoryCoachConversation | null> {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(userId)) {
      return null;
    }

    return this.model
      .findOne({
        _id: new Types.ObjectId(id),
        userId: new Types.ObjectId(userId),
      })
      .lean<HistoryCoachConversation | null>();
  }

  /** Sau mỗi lượt: +1 lượt, và nhớ seed mới nếu lượt đó có seed. */
  async recordTurn(
    id: Types.ObjectId | string,
    lastEntityIds: string[] | null,
  ): Promise<void> {
    await this.model.updateOne(
      { _id: new Types.ObjectId(String(id)) },
      {
        $inc: { turnCount: 1 },
        $set: {
          updatedAt: new Date(),
          ...(lastEntityIds ? { lastEntityIds } : {}),
        },
      },
    );
  }
}
