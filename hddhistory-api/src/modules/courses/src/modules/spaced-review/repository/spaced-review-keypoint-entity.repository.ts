import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { Keypoint } from '../../keypoint/schema/keypoint.schema';

/**
 * Chỉ đọc `Keypoint.entityIds` — cầu nối keypoint ↔ thực thể đồ thị cho GRSR.
 * Tự đăng ký model Keypoint (forFeature) thay vì import KeypointModule, để
 * không thêm một vòng phụ thuộc module.
 */
@Injectable()
export class SpacedReviewKeypointEntityRepository {
  constructor(
    @InjectModel(Keypoint.name) private readonly model: Model<Keypoint>,
  ) {}

  async findEntityIds(keypointIds: string[]): Promise<Map<string, string[]>> {
    const ids = keypointIds.filter(id => Types.ObjectId.isValid(id));
    if (!ids.length) return new Map();

    const rows = await this.model
      .find({ _id: { $in: ids } }, { entityIds: 1 })
      .lean<{ _id: unknown; entityIds?: string[] }[]>();

    return new Map(rows.map(row => [String(row._id), row.entityIds ?? []]));
  }
}
