import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, isValidObjectId, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { GetListExamDto } from '../dto/get-list-exam.dto';
import { ExamStatus } from '../enum/exam.enum';
import { ExamPaper } from '../schema/exam-paper.schema';

@Injectable()
export class ExamPaperRepository extends AbstractRepository<ExamPaper> {
  protected readonly logger = new Logger(ExamPaperRepository.name);

  constructor(
    @InjectModel(ExamPaper.name) model: Model<ExamPaper>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  /** Student catalogue: published papers, newest year first, without questions. */
  async findPublished() {
    return this.model
      .find({ status: ExamStatus.PUBLISHED })
      .select('code title year subject durationMinutes questionCount source')
      .sort({ year: -1, code: 1 })
      .lean();
  }

  async findPublishedById(id: string) {
    return this.model.findOne({ _id: id, status: ExamStatus.PUBLISHED }).lean();
  }

  async findLeanById(id: string) {
    return this.model.findById(id).lean();
  }

  /**
   * Đề (mọi trạng thái) chỉ kèm tên + câu hỏi — cho phiên ôn câu luyện đề làm
   * sai. Id hỏng bị bỏ qua thay vì ném CastError.
   */
  async findQuestionsByIds(
    ids: string[],
  ): Promise<Pick<ExamPaper, '_id' | 'title' | 'questions'>[]> {
    const valid = ids.filter(id => isValidObjectId(id));
    if (!valid.length) return [];

    return this.model
      .find({ _id: { $in: valid } })
      .select('title questions')
      .lean() as unknown as Promise<
      Pick<ExamPaper, '_id' | 'title' | 'questions'>[]
    >;
  }

  async findOption(dto: GetListExamDto) {
    const where: FilterQuery<ExamPaper> = {};
    const { page, take, search, order, orderBy, status, year } = dto;
    if (search?.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      where.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { code: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (status) where.status = status;
    if (year) where.year = year;
    return this.paginateQuery<ExamPaper>({
      where,
      projection: { questions: 0 },
      page,
      take,
      orderBy,
      order,
    });
  }
}
