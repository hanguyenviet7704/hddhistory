import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsNotEmpty,
  IsString,
  Max,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';

import {
  GENERATED_QUESTION_MAX_PER_REQUEST,
  GeneratedQuestionStatus,
} from '../enum/generated-question.enum';

export class GenerateQuestionsDto {
  @ApiPropertyOptional({
    example: 'hoa_uoc_giap_tuat',
    description: 'Chỉ sinh từ đường đi chạm thực thể này',
  })
  @IsOptional()
  @IsString()
  entityId?: string;

  @ApiPropertyOptional({
    example: '665f1c2e8a1b2c3d4e5f6a7b',
    description:
      'Sinh cho keypoint này: đường đi chạm entityIds của keypoint, câu gắn sẵn vào keypoint',
  })
  @IsOptional()
  @IsString()
  keypointId?: string;

  @ApiPropertyOptional({
    example: 'p11_phapthuoc',
    description:
      'Mọi cạnh của đường đi phải chạm một thực thể thuộc thời kỳ này',
  })
  @IsOptional()
  @IsString()
  periodId?: string;

  @ApiPropertyOptional({
    example: 5,
    default: 5,
    description: `Số câu cần sinh (mỗi câu một lượt gọi LLM), tối đa ${GENERATED_QUESTION_MAX_PER_REQUEST}`,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(GENERATED_QUESTION_MAX_PER_REQUEST)
  count?: number;

  @ApiPropertyOptional({
    example: 20261127,
    description:
      'Seed chọn đường đi (cùng seed → cùng đường đi); bỏ trống = ngẫu nhiên',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  seed?: number;
}

export class ImportedQuestionItemDto {
  @ApiProperty({
    example: 0,
    description: 'Chỉ số đường đi trong kết quả /paths',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pathIndex: number;

  @ApiProperty({
    description: 'JSON câu hỏi đúng định dạng prompt yêu cầu (chưa parse)',
  })
  @IsString()
  @MaxLength(5000)
  raw: string;
}

/**
 * Nhập câu do bộ sinh ngoài Gemini soạn. Gửi lại đúng tham số đã gọi /paths
 * (bắt buộc có seed — service kiểm tra) để máy chủ tính lại đúng các đường đi đó.
 */
export class ImportGeneratedQuestionsDto extends GenerateQuestionsDto {
  @ApiProperty({ example: 'claude-opus-5-5' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  model: string;

  @ApiProperty({ example: 'claude-opus-5-5 (Claude Code agent)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  generator: string;

  @ApiProperty({ type: [ImportedQuestionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(GENERATED_QUESTION_MAX_PER_REQUEST)
  @ValidateNested({ each: true })
  @Type(() => ImportedQuestionItemDto)
  items: ImportedQuestionItemDto[];
}

export class ListGeneratedQuestionsDto {
  @ApiPropertyOptional({ enum: GeneratedQuestionStatus, example: 'draft' })
  @IsOptional()
  @IsEnum(GeneratedQuestionStatus)
  status?: GeneratedQuestionStatus;

  @ApiPropertyOptional({ example: 'p11_phapthuoc' })
  @IsOptional()
  @IsString()
  periodId?: string;

  @ApiPropertyOptional({ example: '665f1c2e8a1b2c3d4e5f6a7b' })
  @IsOptional()
  @IsString()
  keypointId?: string;

  @ApiPropertyOptional({ example: 'Hòa ước', description: 'Tìm trong câu hỏi' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number = 20;
}

export class UpdateGeneratedQuestionDto {
  @ApiPropertyOptional({ example: 'Hiệp ước nào được ký năm 1883?' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  question?: string;

  @ApiPropertyOptional({ type: [String], example: ['A', 'B', 'C', 'D'] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  options?: string[];

  @ApiPropertyOptional({
    example: 'A',
    description: 'Phải trùng một phương án',
  })
  @IsOptional()
  @IsString()
  answer?: string;

  @ApiPropertyOptional({ example: 'Theo dữ kiện [1], ...' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  explanation?: string;

  @ApiPropertyOptional({
    example: '665f1c2e8a1b2c3d4e5f6a7b',
    description: 'Keypoint sẽ nhận câu hỏi khi duyệt',
  })
  @IsOptional()
  @IsString()
  keypointId?: string;
}

export class RejectGeneratedQuestionDto {
  @ApiPropertyOptional({ example: 'Phương án nhiễu B cũng đúng' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
