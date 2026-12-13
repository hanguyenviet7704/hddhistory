import { Injectable } from '@nestjs/common';

import { KgServiceClient } from 'src/modules/knowledge-graph/kg-service.client';

import {
  IKgPath,
  IQuestionDraft,
  IQuestionValidation,
} from './interface/generated-question.interface';

/** Đường đi kèm prompt ràng buộc, như kg-service trả. */
export type IGraphPath = IKgPath & { index: number; prompt: string };

/**
 * Phần sinh câu hỏi chạy trên đồ thị — đường đi có seed, prompt ràng buộc, bộ
 * kiểm tra luật — nằm ở kg-service (`/v1/questions/*`). Đây chỉ là lớp gọi.
 */
@Injectable()
export class GeneratedQuestionGraph {
  constructor(private readonly kg: KgServiceClient) {}

  /** Thiếu `seed` → kg-service dùng giờ hiện tại và trả lại seed đã dùng. */
  paths(body: {
    count: number;
    anchorEntityIds: string[];
    periodId?: string;
    seed?: number;
  }): Promise<{ promptVersion: string; seed: number; paths: IGraphPath[] }> {
    return this.kg.post('/v1/questions/paths', body);
  }

  /** Parse câu LLM trả về + kiểm tra luật trên đúng đường đi đó. */
  validate(
    raw: string,
    path: IKgPath,
  ): Promise<{ draft: IQuestionDraft | null; validation: IQuestionValidation }> {
    return this.kg.post('/v1/questions/validate', {
      raw,
      path: { facts: path.facts, entityIds: path.entityIds },
    });
  }

  /** Kiểm tra lại câu đã sửa (draft + đường đi đã lưu cùng nó). */
  async validateDraft(
    draft: { question: string; options: string[]; answer: string; explanation: string },
    path: { facts: string[]; entityIds: string[] },
  ): Promise<IQuestionValidation> {
    const { validation } = await this.kg.post<{ validation: IQuestionValidation }>(
      '/v1/questions/validate-draft',
      { draft, path },
    );
    return validation;
  }

  checkEntities(entityIds: string[]): Promise<{ missing: string[] }> {
    return this.kg.post('/v1/questions/check-entities', { entityIds });
  }
}
