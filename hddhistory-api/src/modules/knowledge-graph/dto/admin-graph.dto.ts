import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { KG_ENTITY_TYPES } from './search-entity.dto';

/**
 * Sửa đồ thị từ trang admin. Kiểm hình dạng ở đây; kiểm theo dữ liệu (thời kỳ,
 * nguồn, loại quan hệ, thực thể có thật, trùng lặp) nằm ở kg-service vì chỉ nó
 * đọc được Neo4j.
 */
export class CreateKgEntityDto {
  @ApiPropertyOptional({
    example: 'tran_cau_giay_1873',
    description: 'Bỏ trống thì tự sinh từ tên',
  })
  @IsOptional()
  @Matches(/^[a-z0-9][a-z0-9_]{0,79}$/, {
    message: 'id chỉ gồm chữ thường không dấu, số và dấu gạch dưới',
  })
  id?: string;

  @ApiProperty({ example: 'Trận Cầu Giấy năm 1873' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiProperty({ enum: KG_ENTITY_TYPES })
  @IsIn(KG_ENTITY_TYPES)
  type: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  aliases?: string[];

  @ApiPropertyOptional({ example: 'ngày 21/12/1873' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ description: 'Ghi chú của người soạn' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;

  @ApiPropertyOptional({
    example: 'p11_phapthuoc',
    nullable: true,
    description: 'Khi sửa: null = bỏ thời kỳ, vắng = giữ nguyên',
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  periodId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Khi sửa: thay toàn bộ danh sách nguồn',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  sourceIds?: string[];
}

/** Trường vắng giữ nguyên; không đổi được id. */
export class UpdateKgEntityDto extends PartialType(
  OmitType(CreateKgEntityDto, ['id'] as const),
) {}

export class KgRelationKeyDto {
  @ApiProperty({ example: 'luu_vinh_phuc' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  head: string;

  @ApiProperty({ example: 'led' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  type: string;

  @ApiProperty({ example: 'tran_cau_giay_1873' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  tail: string;
}

export class CreateKgRelationDto extends KgRelationKeyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  sourceIds?: string[];
}

/** Đoạn văn cần trích thực thể và quan hệ (LLM chỉ đề xuất, không ghi đồ thị). */
export class ExtractPreviewDto {
  @ApiProperty({ description: 'Đoạn văn lịch sử, tối đa 6000 ký tự' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  text: string;

  @ApiPropertyOptional({ example: 's_sgk', description: 'Nguồn của đoạn văn' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  sourceId?: string;
}
