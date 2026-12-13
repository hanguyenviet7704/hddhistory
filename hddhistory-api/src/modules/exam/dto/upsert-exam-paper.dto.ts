import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  ExamQuestionType,
  ExamStatus,
  ExplanationStatus,
} from '../enum/exam.enum';

export class ExamOptionDto {
  @ApiProperty({ example: 'A' })
  @IsString()
  @IsNotEmpty()
  key: string;

  @ApiProperty({ example: 'Tuyên bố Ba-li II.' })
  @IsString()
  @IsNotEmpty()
  text: string;
}

export class ExamStatementDto {
  @ApiProperty({ example: 'a' })
  @IsString()
  @IsNotEmpty()
  key: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  text: string;

  @ApiProperty({ description: 'true = Đúng, false = Sai' })
  @IsBoolean()
  answer: boolean;

  @ApiPropertyOptional({ description: 'Giải thích vì sao Đúng/Sai' })
  @IsOptional()
  @IsString()
  explanation?: string;
}

export class ExamQuestionDto {
  @ApiProperty({ example: 1, description: 'Số thứ tự trong cả đề (1-based)' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ enum: ExamQuestionType })
  @IsEnum(ExamQuestionType)
  type: ExamQuestionType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  stem: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passageSource?: string;

  @ApiPropertyOptional({ example: 'Thế giới – ASEAN' })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({ type: [ExamOptionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamOptionDto)
  options?: ExamOptionDto[];

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @IsString()
  correctKey?: string;

  @ApiPropertyOptional({ type: [ExamStatementDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamStatementDto)
  statements?: ExamStatementDto[];

  @ApiPropertyOptional({ description: 'Lời giải có giải thích' })
  @IsOptional()
  @IsString()
  explanation?: string;
}

export class UpsertExamPaperDto {
  @ApiProperty({ example: '0801' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Đề thi chính thức tốt nghiệp THPT 2026 – Lịch sử' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  year: number;

  @ApiPropertyOptional({ example: 'history', default: 'history' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  durationMinutes?: number;

  @ApiProperty({ type: [ExamQuestionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ExamQuestionDto)
  questions: ExamQuestionDto[];

  @ApiPropertyOptional({ enum: ExamStatus, default: ExamStatus.DRAFT })
  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  answerSource?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  answerVerified?: boolean;

  @ApiPropertyOptional({ enum: ExplanationStatus })
  @IsOptional()
  @IsEnum(ExplanationStatus)
  explanationStatus?: ExplanationStatus;
}
