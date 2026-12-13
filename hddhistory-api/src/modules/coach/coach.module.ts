import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { KeypointModule } from 'src/modules/courses/src/modules/keypoint/keypoint.module';
import { KnowledgeGraphModule } from 'src/modules/knowledge-graph/knowledge-graph.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { CoachAdminController } from './coach-admin.controller';
import { CoachAdminService } from './coach-admin.service';
import { CoachController } from './coach.controller';
import { CoachGraph } from './coach.graph';
import { CoachService } from './coach.service';
import { HistoryCoachConfigRepository } from './repository/history-coach-config.repository';
import { HistoryCoachConversationRepository } from './repository/history-coach-conversation.repository';
import { HistoryCoachTurnRepository } from './repository/history-coach-turn.repository';
import {
  HistoryCoachConfig,
  HistoryCoachConfigSchema,
} from './schema/history-coach-config.schema';
import {
  HistoryCoachConversation,
  HistoryCoachConversationSchema,
} from './schema/history-coach-conversation.schema';
import {
  HistoryCoachTurn,
  HistoryCoachTurnSchema,
} from './schema/history-coach-turn.schema';

/**
 * Coach lịch sử: hỏi–đáp tự do, trả lời CHỈ từ đồ thị tri thức
 * (plans/260930-coach-lich-su/design.md §5).
 *
 * - `KnowledgeGraphModule` → `KgServiceClient`; nhận diện thực thể, chọn dữ
 *   kiện, viết câu trả lời và gợi ý chạy ở kg-service (`CoachGraph`).
 * - `KeypointModule` → `KeypointRepository.findEntityContextById` khi mở từ
 *   màn hình hoàn thành bài.
 * - `AuthModule` (forwardRef như mọi module khác) → `AuthGuard`.
 * - Không LLM: câu trả lời dựng bằng luật + mẫu câu (kg-service
 *   `kg_service/coach/`), nên module không cần cấu hình Gemini nào.
 *
 * Collection `history_coach_*`; 22 collection `coach_*` của coach cũ để
 * nguyên, không ai đọc.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: HistoryCoachConfig.name, schema: HistoryCoachConfigSchema },
      {
        name: HistoryCoachConversation.name,
        schema: HistoryCoachConversationSchema,
      },
      { name: HistoryCoachTurn.name, schema: HistoryCoachTurnSchema },
    ]),
    forwardRef(() => AuthModule),
    KnowledgeGraphModule,
    KeypointModule,
  ],
  controllers: [CoachController, CoachAdminController],
  providers: [
    HistoryCoachConfigRepository,
    HistoryCoachConversationRepository,
    HistoryCoachTurnRepository,
    CoachGraph,
    CoachService,
    CoachAdminService,
  ],
})
export class CoachModule {}
