import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SpacedReviewResultDto {
  @ApiProperty({
    description:
      'Câu vừa được ôn — đúng `questionKey` mà GET /spaced-review/today trả về ' +
      '(`ex:<exerciseId>` hoặc `exam:<paperId>:<order>`)',
    example: 'ex:6650f1c2a1b2c3d4e5f60718',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(128)
  questionKey: string;

  @ApiProperty({ description: 'Trả lời đúng câu này hay không', example: true })
  @IsBoolean()
  correct: boolean;

  @ApiPropertyOptional({
    description:
      'Thời gian trả lời câu này (ms), từ lúc câu hiện ra tới lúc bấm kiểm tra. ' +
      'Tuỳ chọn; khi có, FSRS phân Easy (< 4 s) / Hard (> 20 s) / Good cho câu đúng',
    example: 7500,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3_600_000)
  responseTimeMs?: number;
}

export class SubmitSpacedReviewDto {
  @ApiProperty({
    description: 'Kết quả theo từng câu của phiên ôn vừa xong',
    type: [SpacedReviewResultDto],
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SpacedReviewResultDto)
  results: SpacedReviewResultDto[];
}

/**
 * Câu bài học trả lời ở màn luyện tập (Warm-up, khởi động hằng ngày, quiz
 * keypoint) — nơi không nộp tiến độ bài học. Chỉ khoá `ex:<exerciseId>` của
 * câu trắc nghiệm còn trong nội dung mới được ghi; khoá khác bị bỏ qua.
 */
export class RecordPracticeAnswersDto {
  @ApiProperty({
    description:
      'Câu trắc nghiệm vừa trả lời ngoài bài học và ngoài phiên ôn — ' +
      '`questionKey` = `ex:<exerciseId>`',
    type: [SpacedReviewResultDto],
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SpacedReviewResultDto)
  results: SpacedReviewResultDto[];
}
