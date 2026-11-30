import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { GrsrParamsDto } from './grsr-params.dto';
import { SpacedReviewScheduler } from '../schema/spaced-review-log.schema';

export class TestClockDto {
  @ApiPropertyOptional({ description: 'Bật đồng hồ test (chỉ local)' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    example: 60,
    description: 'Số giây của một ngày lịch ôn khi bật đồng hồ test',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(86400)
  daySeconds?: number;
}

export class UpdateSpacedReviewConfigDto {
  @ApiPropertyOptional({
    enum: SpacedReviewScheduler,
    description:
      'Lịch ôn: leitner (bậc cố định 1/3/7/14/30 ngày), fsrs, hoặc grsr ' +
      '(FSRS-6 + lan truyền trên đồ thị tri thức + phiên theo ngân sách)',
  })
  @IsOptional()
  @IsEnum(SpacedReviewScheduler)
  scheduler?: SpacedReviewScheduler;

  @ApiPropertyOptional({
    description: 'Bật job tối ưu trọng số FSRS theo từng người (hằng ngày)',
  })
  @IsOptional()
  @IsBoolean()
  optimizeEnabled?: boolean;

  @ApiPropertyOptional({
    example: 400,
    description: 'Số lần ôn đã ghi log tối thiểu để tối ưu cho một người',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(50)
  @Max(100000)
  minReviewsForOptimize?: number;

  @ApiPropertyOptional({
    type: GrsrParamsDto,
    description: 'Tham số GRSR — chỉ trường gửi lên mới đổi',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GrsrParamsDto)
  grsr?: GrsrParamsDto;

  @ApiPropertyOptional({
    type: TestClockDto,
    description:
      'Đồng hồ test: 1 ngày lịch ôn = daySeconds giây. Server bỏ qua nếu ' +
      'không có SPACED_REVIEW_TEST_CLOCK_ALLOWED=true hoặc đang production',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TestClockDto)
  testClock?: TestClockDto;
}
