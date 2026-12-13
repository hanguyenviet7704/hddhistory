import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { GetListHistoryVideoDto } from '../dto/history-video.dto';
import { HistoryVideoStatus } from '../enum/history-video.enum';
import { HistoryVideo } from '../schema/history-video.schema';

/** Danh sách không kèm phụ đề — phụ đề chỉ đi cùng chi tiết một tập. */
const LIST_PROJECTION = { captions: 0 };

@Injectable()
export class HistoryVideoRepository extends AbstractRepository<HistoryVideo> {
  protected readonly logger = new Logger(HistoryVideoRepository.name);

  constructor(
    @InjectModel(HistoryVideo.name) model: Model<HistoryVideo>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async findPublished(): Promise<HistoryVideo[]> {
    return this.model
      .find({ status: HistoryVideoStatus.PUBLISHED }, LIST_PROJECTION)
      .sort({ episode: 1 })
      .lean() as unknown as Promise<HistoryVideo[]>;
  }

  async findPublishedById(id: string): Promise<HistoryVideo | null> {
    return this.model
      .findOne({ _id: id, status: HistoryVideoStatus.PUBLISHED })
      .lean() as unknown as Promise<HistoryVideo | null>;
  }

  async findPublishedByCourse(courseId: string): Promise<HistoryVideo | null> {
    return this.model
      .findOne(
        { courseId, status: HistoryVideoStatus.PUBLISHED },
        LIST_PROJECTION,
      )
      .lean() as unknown as Promise<HistoryVideo | null>;
  }

  async findLeanById(id: string): Promise<HistoryVideo | null> {
    return this.model
      .findById(id)
      .lean() as unknown as Promise<HistoryVideo | null>;
  }

  async findOption(dto: GetListHistoryVideoDto) {
    const where: FilterQuery<HistoryVideo> = {};
    const { page, take, search, status } = dto;

    if (search?.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      where.$or = [
        { slug: { $regex: escaped, $options: 'i' } },
        { 'title.vi': { $regex: escaped, $options: 'i' } },
        { periodId: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (status) where.status = status;

    return this.paginateQuery<HistoryVideo>({
      where,
      projection: LIST_PROJECTION,
      page,
      take,
      sort: { episode: 1 },
    });
  }
}
