import { Injectable } from '@nestjs/common';

import {
  CreateKgEntityDto,
  CreateKgRelationDto,
  ExtractPreviewDto,
  KgRelationKeyDto,
  UpdateKgEntityDto,
} from './dto/admin-graph.dto';
import {
  IKgAdminMeta,
  IKgEntityProfile,
  IKgExtractPreview,
  IKgRelationWrite,
} from './interface/entity-profile.interface';
import { KgServiceClient } from './kg-service.client';

/** Gọi LLM có thử lại khi quá tải nên cần lâu hơn mặc định 5 giây. */
const EXTRACT_TIMEOUT_MS = 120_000;

/**
 * Sửa đồ thị tri thức từ trang admin. Neo4j là nguồn chuẩn và chỉ kg-service
 * ghi vào nó; ở đây chỉ chuyển lệnh kèm id người sửa. kg-service nạp lại bản
 * chụp sau mỗi lần ghi, nên tra cứu và Coach thấy ngay dữ liệu mới.
 */
@Injectable()
export class KnowledgeGraphAdminService {
  constructor(private readonly kg: KgServiceClient) {}

  getMeta(): Promise<IKgAdminMeta> {
    return this.kg.write<IKgAdminMeta>('get', '/v1/admin/meta');
  }

  createEntity(dto: CreateKgEntityDto, actor: string): Promise<IKgEntityProfile> {
    return this.kg.write<IKgEntityProfile>('post', '/v1/admin/entities', {
      body: dto,
      actor,
    });
  }

  updateEntity(
    id: string,
    dto: UpdateKgEntityDto,
    actor: string,
  ): Promise<IKgEntityProfile> {
    return this.kg.write<IKgEntityProfile>(
      'put',
      `/v1/admin/entities/${encodeURIComponent(id)}`,
      { body: dto, actor },
    );
  }

  createRelation(dto: CreateKgRelationDto, actor: string): Promise<IKgRelationWrite> {
    return this.kg.write<IKgRelationWrite>('post', '/v1/admin/relations', {
      body: dto,
      actor,
    });
  }

  deleteRelation(key: KgRelationKeyDto, actor: string): Promise<IKgRelationWrite> {
    return this.kg.write<IKgRelationWrite>('delete', '/v1/admin/relations', {
      params: { head: key.head, type: key.type, tail: key.tail },
      actor,
    });
  }

  /** LLM chỉ đề xuất (có gắn nhãn trùng); chưa ghi gì vào đồ thị. */
  extractPreview(dto: ExtractPreviewDto): Promise<IKgExtractPreview> {
    return this.kg.write<IKgExtractPreview>('post', '/v1/extract/preview', {
      body: dto,
      timeoutMs: EXTRACT_TIMEOUT_MS,
    });
  }

  async refreshSnapshot(): Promise<{ version: string; entities: number; relations: number }> {
    return this.kg.post('/v1/snapshot/refresh', {});
  }
}
