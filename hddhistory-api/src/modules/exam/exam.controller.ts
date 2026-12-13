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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AuthGuard } from '@base/guard/auth.guard';

import {
  SaveExamAnswersDto,
  StartExamAttemptDto,
  SubmitExamAttemptDto,
} from './dto/exam-attempt.dto';
import { GetListExamDto } from './dto/get-list-exam.dto';
import { UpsertExamPaperDto } from './dto/upsert-exam-paper.dto';
import { ExamService } from './exam.service';

/**
 * Luyện đề thi tốt nghiệp THPT. Student routes first, then `admin/*` (used by
 * the admin panel). Static segments are declared before `:id` so "attempts"
 * and "admin" are never captured as a paper id.
 */
@ApiTags('EXAMS')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'exams', version: '1' })
export class ExamController {
  constructor(private readonly svc: ExamService) {}

  @Get('')
  list() {
    return this.svc.listPublished();
  }

  @Get('attempts/mine')
  mine() {
    return this.svc.listMine();
  }

  @Get('attempts/:attemptId')
  getAttempt(@Param('attemptId') attemptId: string) {
    return this.svc.getAttempt(attemptId);
  }

  @Put('attempts/:attemptId/answers')
  saveAnswers(
    @Param('attemptId') attemptId: string,
    @Body() dto: SaveExamAnswersDto,
  ) {
    return this.svc.saveAnswers(attemptId, dto.answers);
  }

  @Post('attempts/:attemptId/submit')
  submit(
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitExamAttemptDto,
  ) {
    return this.svc.submit(attemptId, dto.answers);
  }

  @Get('admin/all')
  adminList(@Query() dto: GetListExamDto) {
    return this.svc.adminList(dto);
  }

  @Get('admin/:id')
  adminGet(@Param('id') id: string) {
    return this.svc.adminGet(id);
  }

  @Post('admin')
  adminCreate(@Body() dto: UpsertExamPaperDto) {
    return this.svc.adminCreate(dto);
  }

  @Put('admin/:id')
  adminUpdate(@Param('id') id: string, @Body() dto: UpsertExamPaperDto) {
    return this.svc.adminUpdate(id, dto);
  }

  @Delete('admin/:id')
  adminRemove(@Param('id') id: string) {
    return this.svc.adminRemove(id);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.svc.getForTaking(id);
  }

  @Post(':id/attempts')
  start(@Param('id') id: string, @Body() dto: StartExamAttemptDto) {
    return this.svc.start(id, dto);
  }
}
