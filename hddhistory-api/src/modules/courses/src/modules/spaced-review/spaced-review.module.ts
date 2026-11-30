import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { KnowledgeGraphModule } from 'src/modules/knowledge-graph/knowledge-graph.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { GrsrKernelService } from './grsr/grsr-kernel.service';
import { GrsrService } from './grsr/grsr.service';
import { SpacedReviewConfigRepository } from './repository/spaced-review-config.repository';
import { SpacedReviewItemRepository } from './repository/spaced-review-item.repository';
import { SpacedReviewKeypointEntityRepository } from './repository/spaced-review-keypoint-entity.repository';
import { SpacedReviewLogRepository } from './repository/spaced-review-log.repository';
import { SpacedReviewPropagationLogRepository } from './repository/spaced-review-propagation-log.repository';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import {
  SpacedReviewConfig,
  SpacedReviewConfigSchema,
} from './schema/spaced-review-config.schema';
import {
  SpacedReviewItem,
  SpacedReviewItemSchema,
} from './schema/spaced-review-item.schema';
import {
  SpacedReviewLog,
  SpacedReviewLogSchema,
} from './schema/spaced-review-log.schema';
import {
  SpacedReviewPropagationLog,
  SpacedReviewPropagationLogSchema,
} from './schema/spaced-review-propagation-log.schema';
import {
  SpacedReviewUserParams,
  SpacedReviewUserParamsSchema,
} from './schema/spaced-review-user-params.schema';
import { SpacedReviewConfigController } from './spaced-review-config.controller';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import { SpacedReviewOptimizerJob } from './spaced-review-optimizer.job';
import { SpacedReviewSessionService } from './spaced-review-session.service';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';
import { SpacedReviewController } from './spaced-review.controller';
import { SpacedReviewService } from './spaced-review.service';
import { CourseVersionModule } from '../course-version/course-version.module';
import { Keypoint, KeypointSchema } from '../keypoint/schema/keypoint.schema';
import { UserProgressModule } from '../progress/src/modules/user-progress/user-progress.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SpacedReviewItem.name, schema: SpacedReviewItemSchema },
      { name: SpacedReviewLog.name, schema: SpacedReviewLogSchema },
      { name: SpacedReviewConfig.name, schema: SpacedReviewConfigSchema },
      {
        name: SpacedReviewUserParams.name,
        schema: SpacedReviewUserParamsSchema,
      },
      {
        name: SpacedReviewPropagationLog.name,
        schema: SpacedReviewPropagationLogSchema,
      },
      // GRSR chỉ đọc `Keypoint.entityIds` (không import KeypointModule).
      { name: Keypoint.name, schema: KeypointSchema },
    ]),
    // GRSR: bản chụp đồ thị tri thức trong bộ nhớ.
    KnowledgeGraphModule,
    // ContentSource: đọc nội dung theo tag đang phát hành.
    forwardRef(() => CourseVersionModule),
    // AuthGuard's dependencies resolve in this module's context — see the same
    // note in saved-course.module.ts.
    forwardRef(() => AuthModule),
    forwardRef(() => UserProgressModule),
  ],
  controllers: [SpacedReviewController, SpacedReviewConfigController],
  providers: [
    SpacedReviewService,
    SpacedReviewSubmitService,
    SpacedReviewSessionService,
    SpacedReviewConfigService,
    SpacedReviewOptimizerJob,
    SpacedReviewItemRepository,
    SpacedReviewLogRepository,
    SpacedReviewConfigRepository,
    SpacedReviewUserParamsRepository,
    SpacedReviewPropagationLogRepository,
    SpacedReviewKeypointEntityRepository,
    GrsrKernelService,
    GrsrService,
  ],
  exports: [SpacedReviewItemRepository],
})
export class SpacedReviewModule {}
