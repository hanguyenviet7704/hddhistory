import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { GrsrSessionRule } from '../grsr/grsr.params';

/** W_c theo lớp quan hệ; mỗi trọng số trong [0, 2]. */
export class GrsrClassWeightsDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  prerequisite?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  causal?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  part_whole?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  temporal?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  participation?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  kinship?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  place?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(2)
  other?: number;
}

/** Tham số GRSR; mọi trường tuỳ chọn — chỉ trường gửi lên mới đổi. */
export class GrsrParamsDto {
  @ApiPropertyOptional({ example: 1, description: 'α — cường độ lan truyền' })
  @IsOptional() @IsNumber() @Min(0) @Max(5)
  alpha?: number;

  @ApiPropertyOptional({ example: 0.5, description: 'γ — suy giảm theo bước' })
  @IsOptional() @IsNumber() @Min(0) @Max(1)
  gamma?: number;

  @ApiPropertyOptional({ example: 2, description: 'k — số bước tối đa (1–2)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2)
  hops?: number;

  @ApiPropertyOptional({ example: 0.5, description: 'ρ_max — trần giảm độ bền' })
  @IsOptional() @IsNumber() @Min(0) @Max(0.9)
  rhoMax?: number;

  @ApiPropertyOptional({ type: GrsrClassWeightsDto })
  @IsOptional() @ValidateNested() @Type(() => GrsrClassWeightsDto)
  classWeights?: GrsrClassWeightsDto;

  @ApiPropertyOptional({ example: 0.5, description: 'Trọng số chung thực thể' })
  @IsOptional() @IsNumber() @Min(0) @Max(1)
  sharedEntityWeight?: number;

  @ApiPropertyOptional({ example: 0.02, description: 'β — phạt tải nhận thức' })
  @IsOptional() @IsNumber() @Min(0) @Max(1)
  beta?: number;

  @ApiPropertyOptional({ example: 300, description: 'T_max (giây), 180–420' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(180) @Max(420)
  budgetSeconds?: number;

  @ApiPropertyOptional({ example: 0.9, description: 'R_target' })
  @IsOptional() @IsNumber() @Min(0.7) @Max(0.97)
  targetRetention?: number;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
    description: 'Giây/câu; null → trung vị responseTimeMs đã ghi (thiếu → 18)',
  })
  @IsOptional() @IsNumber() @Min(5) @Max(120)
  secondsPerQuestion?: number | null;

  @ApiPropertyOptional({ example: 7, description: 'Δt — tầm nhìn (ngày)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30)
  horizonDays?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'κ_max — số keypoint tối đa một lần sai đẩy (0 = không giới hạn)',
  })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(200)
  maxTargetsPerFailure?: number;

  @ApiPropertyOptional({ example: 0.01, description: 'ε — phần trừ tối thiểu' })
  @IsOptional() @IsNumber() @Min(0) @Max(0.5)
  minDelta?: number;

  @ApiPropertyOptional({
    enum: GrsrSessionRule,
    example: GrsrSessionRule.GAIN,
    description: 'Chọn phiên: gain (tối ưu) | due_first (theo hạn)',
  })
  @IsOptional() @IsEnum(GrsrSessionRule)
  sessionRule?: GrsrSessionRule;
}
