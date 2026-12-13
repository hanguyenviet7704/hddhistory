import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { LoggerModule } from '@base/logging/logger.module';
import { SpacedReviewModule } from 'src/modules/courses/src/modules/spaced-review/spaced-review.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { ExamController } from './exam.controller';
import { ExamService } from './exam.service';
import { ExamAttemptRepository } from './repository/exam-attempt.repository';
import { ExamPaperRepository } from './repository/exam-paper.repository';
import { ExamAttempt, ExamAttemptSchema } from './schema/exam-attempt.schema';
import { ExamPaper, ExamPaperSchema } from './schema/exam-paper.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExamPaper.name, schema: ExamPaperSchema },
      { name: ExamAttempt.name, schema: ExamAttemptSchema },
    ]),
    forwardRef(() => AuthModule),
    LoggerModule,
    // SpacedReviewSubmitService: câu trắc nghiệm đã làm vào lịch ôn. Vòng
    // ngược lại (lịch ôn đọc đề qua ExamPaperRepository) nên cần forwardRef.
    forwardRef(() => SpacedReviewModule),
  ],
  controllers: [ExamController],
  providers: [ExamService, ExamPaperRepository, ExamAttemptRepository],
  exports: [ExamService, ExamPaperRepository],
})
export class ExamModule {}
