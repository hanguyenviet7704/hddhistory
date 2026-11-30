import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AuthGuard } from '@base/guard/auth.guard';

import { UpdateSpacedReviewConfigDto } from './dto/spaced-review-config.dto';
import { SpacedReviewConfigService } from './spaced-review-config.service';

/**
 * Công tắc admin "Lịch ôn: Leitner | FSRS" + job tối ưu trọng số.
 *
 * AuthGuard-only, không @Roles(ADMIN) — cùng lý do đã ghi ở
 * `coach-admin.controller.ts` (tài khoản admin thật mang `role: USER`).
 */
@ApiTags('COURSES-SPACED-REVIEW-CONFIG')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'spaced-review-config', version: '1' })
export class SpacedReviewConfigController {
  constructor(private readonly configService: SpacedReviewConfigService) {}

  @Get('')
  getConfig() {
    return this.configService.getConfigView();
  }

  @Put('')
  updateConfig(@Body() dto: UpdateSpacedReviewConfigDto) {
    return this.configService.updateConfig(dto);
  }
}
