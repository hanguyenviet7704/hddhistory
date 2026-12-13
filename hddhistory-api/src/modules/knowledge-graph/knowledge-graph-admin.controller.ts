import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '@base/decorator/current-user.decorator';
import { AuthGuard } from '@base/guard/auth.guard';
import { IUser } from 'src/modules/user/src/modules/auth/interface/user.interface';

import {
  CreateKgEntityDto,
  CreateKgRelationDto,
  ExtractPreviewDto,
  KgRelationKeyDto,
  UpdateKgEntityDto,
} from './dto/admin-graph.dto';
import { KnowledgeGraphAdminService } from './knowledge-graph-admin.service';

/**
 * Sửa đồ thị tri thức (Neo4j là nguồn chuẩn) cho trang admin.
 *
 * AuthGuard-only, KHÔNG @Roles(ADMIN): cùng lý do và cùng lỗ hổng đã ghi ở
 * `onboarding-taxonomy.controller.ts` (không có gì điền `user.role`, tài khoản
 * admin thật mang `role: USER`). Đóng lỗ này phải làm một lượt cho cả mặt admin.
 */
@ApiTags('KNOWLEDGE-GRAPH-ADMIN')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'knowledge-graph/admin', version: '1' })
export class KnowledgeGraphAdminController {
  constructor(private readonly svc: KnowledgeGraphAdminService) {}

  @ApiOperation({ summary: 'Danh mục cho form: loại thực thể, loại quan hệ, thời kỳ, nguồn' })
  @Get('meta')
  getMeta() {
    return this.svc.getMeta();
  }

  @ApiOperation({ summary: 'Thêm thực thể; id bỏ trống thì tự sinh từ tên' })
  @Post('entities')
  createEntity(@Body() dto: CreateKgEntityDto, @CurrentUser() user: IUser) {
    return this.svc.createEntity(dto, actorOf(user));
  }

  @ApiOperation({ summary: 'Sửa thực thể; trường vắng giữ nguyên' })
  @Put('entities/:id')
  updateEntity(
    @Param('id') id: string,
    @Body() dto: UpdateKgEntityDto,
    @CurrentUser() user: IUser,
  ) {
    return this.svc.updateEntity(id, dto, actorOf(user));
  }

  @ApiOperation({ summary: 'Thêm quan hệ head —type→ tail' })
  @Post('relations')
  createRelation(@Body() dto: CreateKgRelationDto, @CurrentUser() user: IUser) {
    return this.svc.createRelation(dto, actorOf(user));
  }

  @ApiOperation({ summary: 'Xoá quan hệ head —type→ tail' })
  @Delete('relations')
  deleteRelation(@Query() key: KgRelationKeyDto, @CurrentUser() user: IUser) {
    return this.svc.deleteRelation(key, actorOf(user));
  }

  @ApiOperation({
    summary: 'Trích thực thể và quan hệ từ đoạn văn bằng LLM (chỉ đề xuất, chưa ghi)',
  })
  @Post('extract-preview')
  extractPreview(@Body() dto: ExtractPreviewDto) {
    return this.svc.extractPreview(dto);
  }

  @ApiOperation({ summary: 'Ép kg-service nạp lại bản chụp từ Neo4j' })
  @Post('refresh-snapshot')
  refreshSnapshot() {
    return this.svc.refreshSnapshot();
  }
}

const actorOf = (user: IUser | undefined): string =>
  String(user?.id ?? (user as { _id?: unknown } | undefined)?._id ?? 'unknown');
