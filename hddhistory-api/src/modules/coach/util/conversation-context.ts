import { BadRequestException, NotFoundException } from '@nestjs/common';

import { KeypointRepository } from 'src/modules/courses/src/modules/keypoint/repository/keypoint.repository';
import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { KnowledgeGraphSnapshotService } from 'src/modules/knowledge-graph/knowledge-graph-snapshot.service';

import { CreateCoachConversationDto } from '../dto/coach-request.dto';
import { CoachContextKind } from '../enum/coach.enum';
import { displayName, existingIds } from '../retrieval/kg-graph.util';

/** Tối đa thực thể ngữ cảnh khi mở từ keypoint. */
const MAX_CONTEXT_ENTITIES = 5;

export interface ConversationContext {
  snapshot: KgSnapshot;
  contextKind: CoachContextKind;
  entityId?: string;
  keypointId?: string;
  title: string | null;
  contextEntityIds: string[];
}

/** Cuộc trò chuyện mở từ đâu: tự do, một thực thể, hay một bài học (keypoint). */
export async function resolveConversationContext(
  dto: CreateCoachConversationDto,
  snapshotService: KnowledgeGraphSnapshotService,
  keypointRepository: KeypointRepository,
): Promise<ConversationContext> {
  const entityId = dto.entityId?.trim() || undefined;
  const keypointId = dto.keypointId?.trim() || undefined;
  if (entityId && keypointId) {
    throw new BadRequestException(
      'Chỉ gửi một trong hai: entityId hoặc keypointId',
    );
  }

  if (entityId) {
    const snapshot = await snapshotService.get();
    const entity = snapshot.entities.get(entityId);
    if (!entity) {
      throw new BadRequestException(
        `Không có thực thể '${entityId}' trong tư liệu lịch sử`,
      );
    }
    return {
      snapshot,
      contextKind: CoachContextKind.ENTITY,
      entityId,
      title: displayName(entity),
      contextEntityIds: [entity.id],
    };
  }

  if (keypointId) {
    const keypoint = await keypointRepository.findEntityContextById(keypointId);
    if (!keypoint) throw new NotFoundException('Không tìm thấy bài học');
    const snapshot = await snapshotService.get();
    return {
      snapshot,
      contextKind: CoachContextKind.KEYPOINT,
      keypointId,
      title: keypoint.title?.vi?.trim() || null,
      contextEntityIds: existingIds(keypoint.entityIds, snapshot, MAX_CONTEXT_ENTITIES),
    };
  }

  return {
    snapshot: await snapshotService.get(),
    contextKind: CoachContextKind.FREE,
    title: null,
    contextEntityIds: [],
  };
}
