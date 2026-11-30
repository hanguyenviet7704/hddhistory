import {
  Body,
  Controller,
  Get,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '@base/decorator/current-user.decorator';
import { AuthGuard } from '@base/guard/auth.guard';
import { IUser } from 'src/modules/user/src/modules/auth/interface/user.interface';

import { CoachAdminService } from './coach-admin.service';
import {
  ListCoachTurnsDto,
  UpdateCoachConfigDto,
} from './dto/coach-request.dto';
import {
  CoachAdminTurnPageDto,
  CoachConfigViewDto,
} from './dto/coach-response.dto';

/**
 * Cấu hình và nhật ký của coach lịch sử cho trang admin.
 *
 * AuthGuard-only, KHÔNG @Roles(ADMIN) — cùng lý do và cùng lỗ hổng đã ghi ở
 * `onboarding-taxonomy.controller.ts`: không có gì điền `user.role` (tài khoản
 * admin thật mang `role: USER`), nên chốt vai trò chỉ 403 chính trang admin.
 * Đóng lỗ này phải làm một lượt cho cả mặt admin, không riêng ở đây.
 */
@ApiTags('COACH-ADMIN')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'coach/admin', version: '1' })
export class CoachAdminController {
  constructor(private readonly coachAdminService: CoachAdminService) {}

  @ApiOperation({ summary: 'Cấu hình coach (bật/tắt, model, số câu hỏi/ngày)' })
  @ApiOkResponse({ type: CoachConfigViewDto })
  @Get('config')
  getConfig() {
    return this.coachAdminService.getConfig();
  }

  @ApiOperation({ summary: 'Sửa cấu hình coach; trường vắng giữ nguyên' })
  @ApiOkResponse({ type: CoachConfigViewDto })
  @Put('config')
  updateConfig(@Body() dto: UpdateCoachConfigDto, @CurrentUser() user: IUser) {
    return this.coachAdminService.updateConfig(dto, user);
  }

  @ApiOperation({
    summary: 'Nhật ký câu hỏi, mới nhất trước — lọc no_data để bổ sung đồ thị',
  })
  @ApiOkResponse({ type: CoachAdminTurnPageDto })
  @Get('turns')
  listTurns(@Query() dto: ListCoachTurnsDto) {
    return this.coachAdminService.listTurns(dto);
  }
}
