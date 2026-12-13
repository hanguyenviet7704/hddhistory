import { ApiProperty } from '@nestjs/swagger';

import { KgEntityType } from 'src/modules/knowledge-graph/interface/entity-profile.interface';

import { CoachContextKind, CoachTurnStatus } from '../enum/coach.enum';
import {
  CoachAdminFactView,
  CoachAdminTurnPage,
  CoachAdminTurnView,
  CoachConfigView,
  CoachConversationContextView,
  CoachConversationView,
  CoachEntityRef,
  CoachFactView,
  CoachTurnView,
} from '../interface/coach.interface';

/*
 * Chỉ để Swagger mô tả hình dạng `data` (bọc trong {statusCode, message,
 * data} của ResponseInterceptor). Mỗi lớp `implements` interface tương ứng
 * nên tài liệu không thể lệch khỏi thứ service thật trả về mà tsc không kêu.
 */

const ENTITY_TYPES: KgEntityType[] = ['figure', 'event', 'organization', 'place'];

export class CoachStatusResponseDto {
  @ApiProperty({ example: true })
  enabled: boolean;
}

export class CoachEntityRefDto implements CoachEntityRef {
  @ApiProperty({ example: 'tran_hung_dao' })
  id: string;

  @ApiProperty({ enum: ENTITY_TYPES, example: 'figure' })
  type: KgEntityType;

  @ApiProperty({ example: 'Trần Hưng Đạo', description: 'Tên đã bỏ phần ngoặc' })
  name: string;
}

export class CoachFactViewDto implements CoachFactView {
  @ApiProperty({ example: 1, description: 'Khớp marker [n] trong answer' })
  n: number;

  @ApiProperty({ example: 'Trần Hưng Đạo lãnh đạo Trận Bạch Đằng năm 1288' })
  text: string;

  @ApiProperty({ type: [String], example: ['Đại Việt sử ký toàn thư'] })
  sources: string[];
}

export class CoachTurnViewDto implements CoachTurnView {
  @ApiProperty({ example: '66f1c0ffee00000000000002' })
  id: string;

  @ApiProperty({ example: 'Trần Hưng Đạo đánh quân Nguyên thế nào?' })
  question: string;

  @ApiProperty({
    example: 'Trần Hưng Đạo lãnh đạo Trận Bạch Đằng năm 1288 [1].',
    description: 'Có marker [1], [2]… khớp facts[].n',
  })
  answer: string;

  @ApiProperty({ enum: CoachTurnStatus, example: CoachTurnStatus.ANSWERED })
  status: CoachTurnStatus;

  @ApiProperty({
    type: [CoachFactViewDto],
    description: 'Chỉ dữ kiện được dẫn, đánh số lại 1..k theo thứ tự dẫn',
  })
  facts: CoachFactViewDto[];

  @ApiProperty({ type: [CoachEntityRefDto], description: 'Thực thể coach dựa vào' })
  entities: CoachEntityRefDto[];

  @ApiProperty({ type: [CoachEntityRefDto], description: '0–3 thực thể gợi ý hỏi tiếp' })
  followUps: CoachEntityRefDto[];

  @ApiProperty({ type: [String], example: ['Nhà Trần được thành lập ra sao?'] })
  suggestions: string[];

  @ApiProperty({ example: '2026-09-30T08:00:00.000Z' })
  createdAt: string;
}

export class CoachConversationContextDto implements CoachConversationContextView {
  @ApiProperty({ enum: CoachContextKind, example: CoachContextKind.ENTITY })
  kind: CoachContextKind;

  @ApiProperty({ type: String, nullable: true, example: 'Trần Hưng Đạo' })
  title: string | null;

  @ApiProperty({ type: [CoachEntityRefDto] })
  entities: CoachEntityRefDto[];
}

export class CoachConversationViewDto implements CoachConversationView {
  @ApiProperty({ example: '66f1c0ffee00000000000001' })
  id: string;

  @ApiProperty({ type: CoachConversationContextDto })
  context: CoachConversationContextDto;

  @ApiProperty({ type: [String], description: '3 câu hỏi gợi ý mở đầu' })
  suggestions: string[];

  @ApiProperty({ type: [CoachTurnViewDto], description: 'POST tạo mới → []' })
  turns: CoachTurnViewDto[];

  @ApiProperty({ example: '2026-09-30T08:00:00.000Z' })
  createdAt: string;
}

export class CoachConfigViewDto implements CoachConfigView {
  @ApiProperty({ example: true })
  enabled: boolean;

  @ApiProperty({ type: String, nullable: true, example: null })
  model: string | null;

  @ApiProperty({ example: 'kg-rules', description: 'Bộ trả lời của coach (luật trên đồ thị, không LLM)' })
  defaultModel: string;

  @ApiProperty({ example: 50 })
  dailyQuestionLimit: number;
}

export class CoachAdminFactViewDto implements CoachAdminFactView {
  @ApiProperty({ example: 1, description: 'Số hiệu gốc' })
  n: number;

  @ApiProperty()
  text: string;
}

export class CoachAdminTurnViewDto
  extends CoachTurnViewDto
  implements CoachAdminTurnView
{
  @ApiProperty()
  conversationId: string;

  @ApiProperty()
  userId: string;

  @ApiProperty({ example: 'match', enum: ['match', 'llm', 'carry', 'none'] })
  linkMethod: string;

  @ApiProperty({
    type: [CoachAdminFactViewDto],
    description: 'Mọi dữ kiện đã đưa vào prompt, số hiệu gốc',
  })
  allFacts: CoachAdminFactViewDto[];

  @ApiProperty({ type: [String] })
  validationErrors: string[];

  @ApiProperty({ type: String, nullable: true, example: 'kg-rules' })
  model: string | null;

  @ApiProperty({ example: 1840 })
  latencyMs: number;
}

export class CoachAdminTurnPageDto implements CoachAdminTurnPage {
  @ApiProperty({ type: [CoachAdminTurnViewDto], description: 'Mới nhất trước' })
  items: CoachAdminTurnViewDto[];

  @ApiProperty({ example: 120 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;
}
