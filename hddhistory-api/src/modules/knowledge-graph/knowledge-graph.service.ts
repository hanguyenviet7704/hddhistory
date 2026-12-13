import { Injectable, NotFoundException } from '@nestjs/common';

import { GetRelatedEntityDto, SearchEntityDto } from './dto/search-entity.dto';
import {
  IKgEntityProfile,
  IKgEntitySummary,
  IKgOverview,
  IKgRelatedEntity,
} from './interface/entity-profile.interface';
import { KgServiceClient } from './kg-service.client';

/** Tra cứu đồ thị: kiểm tra đầu vào ở controller, phần đọc đồ thị ở kg-service. */
@Injectable()
export class KnowledgeGraphService {
  constructor(private readonly kg: KgServiceClient) {}

  async search(dto: SearchEntityDto): Promise<IKgEntitySummary[]> {
    return (
      (await this.kg.get<IKgEntitySummary[]>('/v1/entities', {
        q: dto.q ?? '',
        limit: dto.limit ?? 20,
        type: dto.type,
        periodId: dto.periodId,
      })) ?? []
    );
  }

  async getOverview(): Promise<IKgOverview> {
    const overview = await this.kg.get<IKgOverview>('/v1/overview');
    if (!overview) throw new NotFoundException('Chưa có đồ thị tri thức');
    return overview;
  }

  async getProfile(id: string): Promise<IKgEntityProfile> {
    const profile = await this.kg.get<IKgEntityProfile>(
      `/v1/entities/${encodeURIComponent(id)}`,
    );
    if (!profile) {
      throw new NotFoundException(`Không tìm thấy thực thể có id '${id}'`);
    }
    return profile;
  }

  async getRelated(
    id: string,
    dto: GetRelatedEntityDto,
  ): Promise<IKgRelatedEntity[]> {
    // 404 khi thực thể không tồn tại; tồn tại mà chưa nối quan hệ nào → [] (200).
    const related = await this.kg.get<IKgRelatedEntity[]>(
      `/v1/entities/${encodeURIComponent(id)}/related`,
      { maxHops: dto.maxHops ?? 2, limit: dto.limit ?? 20 },
    );
    if (!related) {
      throw new NotFoundException(`Không tìm thấy thực thể có id '${id}'`);
    }
    return related;
  }
}
