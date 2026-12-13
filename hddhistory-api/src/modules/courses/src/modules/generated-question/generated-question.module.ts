import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ConfigurationProvider } from '@base/config/configuration.provider';
import { KnowledgeGraphModule } from 'src/modules/knowledge-graph/knowledge-graph.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { GeminiQuestionClient } from './ai/gemini-question.client';
import { GeneratedQuestionGenerateService } from './generated-question-generate.service';
import { GeneratedQuestionPublishService } from './generated-question-publish.service';
import { GeneratedQuestionController } from './generated-question.controller';
import { GeneratedQuestionGraph } from './generated-question.graph';
import { GeneratedQuestionService } from './generated-question.service';
import { GeneratedQuestionRepository } from './repository/generated-question.repository';
import { ReviewTargetRepository } from './repository/review-target.repository';
import {
  GeneratedQuestion,
  GeneratedQuestionSchema,
} from './schema/generated-question.schema';
import { Keypoint, KeypointSchema } from '../keypoint/schema/keypoint.schema';
import {
  LearningItem,
  LearningItemSchema,
} from '../learning-item/schema/learning-item.schema';

/**
 * Câu hỏi trắc nghiệm sinh từ đường đi trên đồ thị tri thức + hàng đợi duyệt.
 * Phần chạy trên đồ thị (đường đi, prompt, kiểm tra luật) ở kg-service qua
 * `GeneratedQuestionGraph`; đăng câu đã duyệt vào `learning_item` của keypoint.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: GeneratedQuestion.name, schema: GeneratedQuestionSchema },
      { name: Keypoint.name, schema: KeypointSchema },
      { name: LearningItem.name, schema: LearningItemSchema },
    ]),
    KnowledgeGraphModule,
    // AuthGuard's dependencies resolve in this module's context — see the same
    // note in saved-course.module.ts.
    forwardRef(() => AuthModule),
  ],
  controllers: [GeneratedQuestionController],
  providers: [
    // Gemini client đọc GEMINI_* từ `Configuration`, như learning-import.
    ConfigurationProvider,
    GeminiQuestionClient,
    GeneratedQuestionRepository,
    ReviewTargetRepository,
    GeneratedQuestionService,
    GeneratedQuestionGenerateService,
    GeneratedQuestionPublishService,
    GeneratedQuestionGraph,
  ],
})
export class GeneratedQuestionModule {}
