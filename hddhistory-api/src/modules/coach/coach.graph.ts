import { Injectable } from '@nestjs/common';

import { KgServiceClient } from 'src/modules/knowledge-graph/kg-service.client';

import { CoachLinkMethod, CoachTurnStatus } from './enum/coach.enum';
import { CoachEntityRef, ICoachFact } from './interface/coach.interface';

/** Kết quả một lượt hỏi do kg-service tính (nhận diện thực thể + câu trả lời). */
export interface ICoachTurnResult {
  link: { method: CoachLinkMethod; seeds: string[]; outOfScope: boolean };
  outcome: {
    status: CoachTurnStatus;
    answer: string;
    facts: ICoachFact[];
    citedFacts: number[];
    followUpEntityIds: string[];
    suggestions: string[];
  };
}

/** Tên/loại thực thể, tên nguồn, gợi ý — thay cho việc giữ bản chụp đồ thị. */
export interface ICoachRefs {
  entities: Record<string, CoachEntityRef>;
  sources: Record<string, string>;
  suggestions?: string[];
  existing?: string[];
}

/**
 * Coach lịch sử chạy trên đồ thị ở kg-service (`/v1/coach/*`): câu hỏi →
 * thực thể → loại câu hỏi → dữ kiện → câu tiếng Việt từ mẫu → gợi ý. Không có
 * LLM nào trong đường đi. Phía API chỉ còn kiểm tra, giới hạn, lưu Mongo.
 */
@Injectable()
export class CoachGraph {
  constructor(private readonly kg: KgServiceClient) {}

  turn(
    question: string,
    conversation: { lastEntityIds?: string[] | null; contextEntityIds?: string[] | null },
    maxSeeds: number,
  ): Promise<ICoachTurnResult> {
    return this.kg.post('/v1/coach/turn', {
      question,
      conversation: {
        lastEntityIds: conversation.lastEntityIds ?? null,
        contextEntityIds: conversation.contextEntityIds ?? null,
      },
      maxSeeds,
    });
  }

  refs(body: {
    entityIds?: string[];
    sourceIds?: string[];
    /** Có → trả `suggestions` (gợi ý mở đầu cho các thực thể ngữ cảnh). */
    contextEntityIds?: string[] | null;
    /** Có → trả `existing`: các id có thật, bỏ trùng, tối đa `maxCandidates`. */
    candidateEntityIds?: string[] | null;
    maxCandidates?: number;
  }): Promise<ICoachRefs> {
    return this.kg.post('/v1/coach/refs', {
      entityIds: body.entityIds ?? [],
      sourceIds: body.sourceIds ?? [],
      contextEntityIds: body.contextEntityIds ?? null,
      candidateEntityIds: body.candidateEntityIds ?? null,
      maxCandidates: body.maxCandidates ?? 5,
    });
  }
}
