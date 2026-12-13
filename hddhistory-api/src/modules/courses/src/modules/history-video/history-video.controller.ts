import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AuthGuard } from '@base/guard/auth.guard';

import {
  CreateHistoryVideoDto,
  GetListHistoryVideoDto,
  UpdateHistoryVideoDto,
  WatchedHistoryVideoDto,
} from './dto/history-video.dto';
import { HistoryVideoService } from './history-video.service';

/**
 * Video "Dòng chảy lịch sử". Route admin chỉ có AuthGuard, giống các module
 * cấu hình khác (study-themes, home-banner) — chưa có guard vai trò admin.
 */
@ApiTags('HISTORY-VIDEOS')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'history-videos', version: '1' })
export class HistoryVideoController {
  constructor(private readonly historyVideoService: HistoryVideoService) {}

  // ------------------------------------------------------------------ app

  @Get('')
  listPublished() {
    return this.historyVideoService.listPublished();
  }

  @Get('by-course/:courseId')
  getByCourse(@Param('courseId') courseId: string) {
    return this.historyVideoService.getPublishedByCourse(courseId);
  }

  @Get('admin')
  findAll(@Query() dto: GetListHistoryVideoDto) {
    return this.historyVideoService.findAll(dto);
  }

  @Get('admin/:id')
  findOne(@Param('id') id: string) {
    return this.historyVideoService.findOne(id);
  }

  @Get(':id')
  getPublished(@Param('id') id: string) {
    return this.historyVideoService.getPublished(id);
  }

  @Get(':id/quiz')
  getQuiz(@Param('id') id: string) {
    return this.historyVideoService.getQuiz(id);
  }

  @Post(':id/watched')
  markWatched(@Param('id') id: string, @Body() dto: WatchedHistoryVideoDto) {
    return this.historyVideoService.markWatched(id, dto);
  }

  // ---------------------------------------------------------------- admin

  @Post('')
  create(@Body() dto: CreateHistoryVideoDto) {
    return this.historyVideoService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateHistoryVideoDto) {
    return this.historyVideoService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.historyVideoService.remove(id);
  }
}
