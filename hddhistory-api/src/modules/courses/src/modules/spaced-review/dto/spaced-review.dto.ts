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
    description: 'Keypoint vừa được ôn',
    example: '6650f1c2a1b2c3d4e5f60718',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(64)
  keypointId: string;

  @ApiProperty({
    description:
      'true khi mọi câu của keypoint này trong phiên đều đúng; một câu sai là false',
    example: true,
  })
  @IsBoolean()
  correct: boolean;

  @ApiPropertyOptional({
    description:
      'Thời gian trả lời trung bình mỗi câu của keypoint này (ms). Tuỳ chọn — ' +
      'app cũ không gửi; khi có, FSRS dùng để phân Hard/Good/Easy',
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
    description: 'Kết quả theo từng keypoint của phiên ôn vừa xong',
    type: [SpacedReviewResultDto],
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SpacedReviewResultDto)
  results: SpacedReviewResultDto[];
}
