import { BadRequestException, NotFoundException } from '@nestjs/common';

import { KeypointRepository } from 'src/modules/courses/src/modules/keypoint/repository/keypoint.repository';

import { CoachGraph } from '../coach.graph';
import { CreateCoachConversationDto } from '../dto/coach-request.dto';
import { CoachContextKind } from '../enum/coach.enum';

/** Tối đa thực thể ngữ cảnh khi mở từ keypoint. */
const MAX_CONTEXT_ENTITIES = 5;

export interface ConversationContext {
  contextKind: CoachContextKind;
  entityId?: string;
  keypointId?: string;
  title: string | null;
  contextEntityIds: string[];
}

/** Cuộc trò chuyện mở từ đâu: tự do, một thực thể, hay một bài học (keypoint). */
export async function resolveConversationContext(
  dto: CreateCoachConversationDto,
  graph: CoachGraph,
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
    const entity = (await graph.refs({ entityIds: [entityId] })).entities[entityId];
    if (!entity) {
      throw new BadRequestException(
        `Không có thực thể '${entityId}' trong tư liệu lịch sử`,
      );
    }
    return {
      contextKind: CoachContextKind.ENTITY,
      entityId,
      title: entity.name,
      contextEntityIds: [entity.id],
    };
  }

  if (keypointId) {
    const keypoint = await keypointRepository.findEntityContextById(keypointId);
    if (!keypoint) throw new NotFoundException('Không tìm thấy bài học');
    const { existing } = await graph.refs({
      candidateEntityIds: keypoint.entityIds ?? [],
      maxCandidates: MAX_CONTEXT_ENTITIES,
    });
    return {
      contextKind: CoachContextKind.KEYPOINT,
      keypointId,
      title: keypoint.title?.vi?.trim() || null,
      contextEntityIds: existing ?? [],
    };
  }

  return {
    contextKind: CoachContextKind.FREE,
    title: null,
    contextEntityIds: [],
  };
}
