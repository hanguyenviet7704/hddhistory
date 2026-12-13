import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

import { TranslationDto } from '@utils/dto/common.dto';
import { PageOptionsDto } from '@utils/dto/paging/page.dto';

import { HistoryVideoStatus } from '../enum/history-video.enum';

export class HistoryVideoCaptionDto {
  @ApiProperty({ example: 0.8 })
  @IsNumber()
  @Min(0)
  start: number;

  @ApiProperty({ example: 6.6 })
  @IsNumber()
  @Min(0)
  end: number;

  @ApiProperty()
  @IsString()
  text: string;
}

export class HistoryVideoChapterDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  index: number;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty({ example: 26.7 })
  @IsNumber()
  @Min(0)
  startSec: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lessonId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  keypointId?: string | null;
}

export class CreateHistoryVideoDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  episode: number;

  @ApiProperty({ example: 'hdd-vid-01' })
  @IsString()
  @IsNotEmpty()
  slug: string;

  @ApiProperty({ type: TranslationDto })
  @ValidateNested()
  @Type(() => TranslationDto)
  title: TranslationDto;

  @ApiPropertyOptional({ type: TranslationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TranslationDto)
  description?: TranslationDto;

  @ApiPropertyOptional({ example: 'p01_hongbang' })
  @IsOptional()
  @IsString()
  periodId?: string | null;

  @ApiPropertyOptional({ example: '~2879 TCN – 258 TCN' })
  @IsOptional()
  @IsString()
  years?: string | null;

  @ApiPropertyOptional({
    description:
      'Khoá tương ứng. Để trống keypointIds thì server tự lấy keypoint của 5 bài trong khoá.',
  })
  @IsOptional()
  @IsString()
  courseId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keypointIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  entityIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  videoUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thumbnailUrl?: string | null;

  @ApiPropertyOptional({ example: 602 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  durationSec?: number;

  @ApiPropertyOptional({ type: [HistoryVideoChapterDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HistoryVideoChapterDto)
  chapters?: HistoryVideoChapterDto[];

  @ApiPropertyOptional({ type: [HistoryVideoCaptionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HistoryVideoCaptionDto)
  captions?: HistoryVideoCaptionDto[];

  @ApiPropertyOptional({ enum: HistoryVideoStatus })
  @IsOptional()
  @IsEnum(HistoryVideoStatus)
  status?: HistoryVideoStatus;
}

export class UpdateHistoryVideoDto extends PartialType(CreateHistoryVideoDto) {}

export class GetListHistoryVideoDto extends IntersectionType(PageOptionsDto) {
  @ApiPropertyOptional({ enum: HistoryVideoStatus })
  @IsOptional()
  @IsEnum(HistoryVideoStatus)
  status?: HistoryVideoStatus;
}

export class WatchedHistoryVideoDto {
  @ApiProperty({
    description:
      'Phần video thật sự đã phát (0–1, tua không tính). Từ 0.85 mới ghi nhận.',
    example: 0.95,
  })
  @IsNumber()
  @Min(0)
  progress: number;
}
