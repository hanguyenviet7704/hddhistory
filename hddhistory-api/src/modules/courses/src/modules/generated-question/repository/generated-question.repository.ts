import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';
import { IResponseListPage } from '@utils/interface/paging/page.interface';
import { OrderType } from '@utils/type/orderByType';

import { GeneratedQuestionStatus } from '../enum/generated-question.enum';
import { GeneratedQuestion } from '../schema/generated-question.schema';

export interface IGeneratedQuestionFilter {
  status?: GeneratedQuestionStatus;
  periodId?: string;
  keypointId?: string;
  search?: string;
  page?: number;
  take?: number;
}

@Injectable()
export class GeneratedQuestionRepository extends AbstractRepository<GeneratedQuestion> {
  protected readonly logger = new Logger(GeneratedQuestionRepository.name);

  constructor(
    @InjectModel(GeneratedQuestion.name) model: Model<GeneratedQuestion>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async insertMany(rows: Partial<GeneratedQuestion>[]) {
    if (!rows.length) return [];
    const docs = await this.model.insertMany(rows);
    return docs.map(d => d.toJSON());
  }

  async list(
    filter: IGeneratedQuestionFilter,
  ): Promise<IResponseListPage<GeneratedQuestion> & { total: number }> {
    const where: FilterQuery<GeneratedQuestion> = {};
    if (filter.status) where.status = filter.status;
    if (filter.periodId) where.periodId = filter.periodId;
    if (filter.keypointId) where.keypointId = filter.keypointId;
    if (filter.search?.trim()) {
      const escaped = filter.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      where.question = { $regex: escaped, $options: 'i' };
    }

    const [page, total] = await Promise.all([
      this.paginateQuery<GeneratedQuestion>({
        where,
        page: filter.page,
        take: filter.take,
        orderBy: 'createdAt',
        order: OrderType.DESC,
      }),
      this.model.countDocuments(where),
    ]);

    return { ...page, total };
  }

  async findLeanById(id: string): Promise<GeneratedQuestion | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.model.findById(id).lean<GeneratedQuestion>();
  }

  async updateFields(
    id: string,
    patch: Partial<GeneratedQuestion>,
  ): Promise<GeneratedQuestion | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedAt: new Date() } },
        { new: true },
      )
      .lean<GeneratedQuestion>();
  }

  /**
   * Chuyển sang `approved` CHỈ khi chưa duyệt — hai lần bấm duyệt đồng thời
   * thì một lần thắng, lần kia nhận null và đọc lại bản đã duyệt.
   */
  async markApproved(
    id: string,
    patch: Partial<GeneratedQuestion>,
  ): Promise<GeneratedQuestion | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: { $ne: GeneratedQuestionStatus.APPROVED } },
        {
          $set: {
            ...patch,
            status: GeneratedQuestionStatus.APPROVED,
            updatedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean<GeneratedQuestion>();
  }

  async countByStatus(): Promise<Record<string, number>> {
    const rows = await this.model.aggregate<{ _id: string; n: number }>([
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map(r => [r._id, r.n]));
  }
}
