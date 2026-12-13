import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ExamModule } from 'src/modules/exam/exam.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { SpacedReviewConfigRepository } from './repository/spaced-review-config.repository';
import { SpacedReviewLogRepository } from './repository/spaced-review-log.repository';
import { SpacedReviewQuestionRepository } from './repository/spaced-review-question.repository';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import {
  SpacedReviewConfig,
  SpacedReviewConfigSchema,
} from './schema/spaced-review-config.schema';
import {
  SpacedReviewLog,
  SpacedReviewLogSchema,
} from './schema/spaced-review-log.schema';
import {
  SpacedReviewQuestion,
  SpacedReviewQuestionSchema,
} from './schema/spaced-review-question.schema';
import {
  SpacedReviewUserParams,
  SpacedReviewUserParamsSchema,
} from './schema/spaced-review-user-params.schema';
import { SpacedReviewConfigController } from './spaced-review-config.controller';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import { SpacedReviewOptimizerJob } from './spaced-review-optimizer.job';
import { SpacedReviewPracticeService } from './spaced-review-practice.service';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';
import { SpacedReviewController } from './spaced-review.controller';
import { SpacedReviewService } from './spaced-review.service';
import { CourseVersionModule } from '../course-version/course-version.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      // Lịch theo câu. Lịch cũ theo keypoint (`spaced_review_items`) không
      // còn được đăng ký: dữ liệu để nguyên trong Mongo, không đọc/ghi.
      { name: SpacedReviewQuestion.name, schema: SpacedReviewQuestionSchema },
      { name: SpacedReviewLog.name, schema: SpacedReviewLogSchema },
      { name: SpacedReviewConfig.name, schema: SpacedReviewConfigSchema },
      {
        name: SpacedReviewUserParams.name,
        schema: SpacedReviewUserParamsSchema,
      },
    ]),
    // ContentSource: đọc nội dung theo tag đang phát hành.
    forwardRef(() => CourseVersionModule),
    // AuthGuard's dependencies resolve in this module's context — see the same
    // note in saved-course.module.ts.
    forwardRef(() => AuthModule),
    // ExamPaperRepository: đọc câu luyện đề cho phiên ôn.
    forwardRef(() => ExamModule),
  ],
  controllers: [SpacedReviewController, SpacedReviewConfigController],
  providers: [
    SpacedReviewService,
    SpacedReviewSubmitService,
    SpacedReviewPracticeService,
    SpacedReviewConfigService,
    SpacedReviewOptimizerJob,
    SpacedReviewQuestionRepository,
    SpacedReviewLogRepository,
    SpacedReviewConfigRepository,
    SpacedReviewUserParamsRepository,
  ],
  // Bài học (user-progress) và luyện đề (exam) ghi câu đã làm qua đây.
  exports: [SpacedReviewSubmitService],
})
export class SpacedReviewModule {}
