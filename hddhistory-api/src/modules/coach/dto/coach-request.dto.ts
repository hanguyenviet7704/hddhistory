import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { CoachTurnStatus } from '../enum/coach.enum';

export const COACH_QUESTION_MAX_LENGTH = 500;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateCoachConversationDto {
  @ApiPropertyOptional({
    example: 'tran_hung_dao',
    description:
      'Id thực thể đồ thị — mở từ trang hồ sơ thực thể. Không gửi cùng keypointId.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'entityId phải là chuỗi' })
  @MaxLength(200)
  entityId?: string;

  @ApiPropertyOptional({
    example: '66f1c0ffee00000000000001',
    description:
      'Id keypoint — mở từ màn hình hoàn thành bài. Không gửi cùng entityId.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'keypointId phải là chuỗi' })
  @MaxLength(100)
  keypointId?: string;
}

export class AskCoachDto {
  @ApiProperty({
    example: 'Trần Hưng Đạo đánh quân Nguyên thế nào?',
    description: 'Câu hỏi, đã trim, 1–500 ký tự',
    minLength: 1,
    maxLength: COACH_QUESTION_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString({ message: 'Câu hỏi phải là chuỗi' })
  @IsNotEmpty({ message: 'Câu hỏi không được để trống' })
  @MaxLength(COACH_QUESTION_MAX_LENGTH, {
    message: `Câu hỏi tối đa ${COACH_QUESTION_MAX_LENGTH} ký tự`,
  })
  text: string;
}

export class UpdateCoachConfigDto {
  @ApiPropertyOptional({
    example: true,
    description: 'Công tắc tổng. false → mọi endpoint người học trừ /status trả 403',
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    example: 'gemini-flash-lite-latest',
    nullable: true,
    type: String,
    description:
      'Không còn dùng: coach trả lời bằng luật trên đồ thị, không LLM. Vẫn nhận để admin cũ không lỗi.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(100)
  model?: string | null;

  @ApiPropertyOptional({
    example: 50,
    minimum: 1,
    maximum: 1000,
    description: 'Số câu hỏi tối đa mỗi người mỗi ngày (tính từ 00:00 giờ Việt Nam)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  dailyQuestionLimit?: number;
}

export class ListCoachTurnsDto {
  @ApiPropertyOptional({
    enum: CoachTurnStatus,
    example: CoachTurnStatus.NO_DATA,
    description: 'Lọc theo trạng thái; bỏ trống = tất cả',
  })
  @IsOptional()
  @IsEnum(CoachTurnStatus)
  status?: CoachTurnStatus;

  @ApiPropertyOptional({
    example: 'Bạch Đằng',
    description: 'Tìm trong câu hỏi (không phân biệt hoa thường)',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
