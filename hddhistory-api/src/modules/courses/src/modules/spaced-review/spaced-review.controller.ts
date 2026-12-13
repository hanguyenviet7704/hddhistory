import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AuthGuard } from '@base/guard/auth.guard';

import {
  RecordPracticeAnswersDto,
  SubmitSpacedReviewDto,
} from './dto/spaced-review.dto';
import { SpacedReviewPracticeService } from './spaced-review-practice.service';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';
import { SpacedReviewService } from './spaced-review.service';

@ApiTags('COURSES-SPACED-REVIEW')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'spaced-review', version: '1' })
export class SpacedReviewController {
  constructor(
    private readonly spacedReviewService: SpacedReviewService,
    private readonly submitService: SpacedReviewSubmitService,
    private readonly practiceService: SpacedReviewPracticeService,
  ) {}

  @Get('today')
  getToday() {
    return this.spacedReviewService.getToday();
  }

  @Post('answers')
  submit(@Body() dto: SubmitSpacedReviewDto) {
    return this.submitService.submit(dto);
  }

  /** Câu trắc nghiệm bài học trả lời ở màn luyện tập — chỉ ghi lịch ôn. */
  @Post('practice-answers')
  recordPractice(@Body() dto: RecordPracticeAnswersDto) {
    return this.practiceService.record(dto);
  }
}
