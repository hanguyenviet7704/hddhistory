import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

import { ExamAttemptMode } from '../enum/exam.enum';

export class ExamAnswerDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  order: number;

  @ApiPropertyOptional({ example: 'A', description: 'Câu trắc nghiệm' })
  @IsOptional()
  @IsString()
  choice?: string;

  @ApiPropertyOptional({
    example: { a: true, b: false, c: true, d: false },
    description: 'Câu đúng/sai: true = Đúng, false = Sai; ý bỏ trống thì bỏ key',
  })
  @IsOptional()
  @IsObject()
  statements?: Record<string, boolean>;
}

export class StartExamAttemptDto {
  @ApiPropertyOptional({ enum: ExamAttemptMode, default: ExamAttemptMode.EXAM })
  @IsOptional()
  @IsEnum(ExamAttemptMode)
  mode?: ExamAttemptMode;
}

export class SaveExamAnswersDto {
  @ApiProperty({ type: [ExamAnswerDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamAnswerDto)
  answers: ExamAnswerDto[];
}

export class SubmitExamAttemptDto {
  @ApiPropertyOptional({
    type: [ExamAnswerDto],
    description: 'Bản đáp án cuối; bỏ trống thì chấm theo bản nháp đã lưu',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamAnswerDto)
  answers?: ExamAnswerDto[];
}
