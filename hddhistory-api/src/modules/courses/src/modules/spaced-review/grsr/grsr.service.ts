import { Injectable, Logger } from '@nestjs/common';

import { GrsrKernel } from './grsr-kernel';
import { GrsrKernelService, periodOfKeypoint } from './grsr-kernel.service';
import { propagateFailures } from './grsr-propagation';
import { buildSession, GrsrSessionItem, IGrsrSession } from './grsr-session';
import {
  GRSR_DEFAULT_CLASS_WEIGHTS,
  GRSR_FALLBACK_SECONDS_PER_QUESTION,
  GRSR_MIN_TIME_SAMPLES,
  IGrsrParams,
} from './grsr.params';
import { SpacedReviewItemRepository } from '../repository/spaced-review-item.repository';
import { SpacedReviewKeypointEntityRepository } from '../repository/spaced-review-keypoint-entity.repository';
import { SpacedReviewLogRepository } from '../repository/spaced-review-log.repository';
import { SpacedReviewPropagationLogRepository } from '../repository/spaced-review-propagation-log.repository';
import { SpacedReviewConfigService } from '../spaced-review-config.service';

/** Không có đồ thị → nhân rỗng: lợi ích dây chuyền = 0, phiên vẫn dựng được. */
const EMPTY_KERNEL = new GrsrKernel([], GRSR_DEFAULT_CLASS_WEIGHTS, 0, 1);

/** Số mẫu thời gian trả lời gần nhất dùng để lấy trung vị giây/câu. */
const TIME_SAMPLE_WINDOW = 200;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Phần GRSR chạm DB: lan truyền khi sai (sau khi đã chấm) và chọn phiên ôn
 * theo ngân sách. Mọi lỗi ở đây chỉ ghi log — lần ôn của người học không bao
 * giờ hỏng vì GRSR.
 */
@Injectable()
export class GrsrService {
  private readonly logger = new Logger(GrsrService.name);

  constructor(
    private readonly configService: SpacedReviewConfigService,
    private readonly kernelService: GrsrKernelService,
    private readonly itemRepository: SpacedReviewItemRepository,
    private readonly keypointEntityRepository: SpacedReviewKeypointEntityRepository,
    private readonly logRepository: SpacedReviewLogRepository,
    private readonly propagationLogRepository: SpacedReviewPropagationLogRepository,
  ) {}

  /** Trả số keypoint bị ảnh hưởng (0 khi không có gì / lỗi). */
  async propagate(args: {
    userId: string;
    failedKeypointIds: string[];
    reviewedKeypointIds: string[];
    weights: readonly number[] | null;
    now: Date;
  }): Promise<number> {
    if (!args.failedKeypointIds.length) return 0;
    try {
      const params = await this.configService.grsrParams();
      const graph = await this.kernelService.graph(params);
      if (!graph || params.alpha <= 0) return 0;

      const items = await this.itemRepository.findAllForUser(args.userId);
      const entitiesByKeypoint = await this.keypointEntityRepository.findEntityIds(
        items.map(item => item.keypointId),
      );
      const changes = propagateFailures({
        failedKeypointIds: args.failedKeypointIds,
        reviewedKeypointIds: new Set(args.reviewedKeypointIds),
        items: items as any,
        entitiesByKeypoint,
        kernel: graph.kernel,
        params,
        now: args.now,
        weights: args.weights,
      });

      await this.itemRepository.applyPropagation(
        args.userId,
        changes.map(c => ({ keypointId: c.keypointId, dueAt: c.dueAfter, fsrs: c.fsrs })),
      );
      await this.propagationLogRepository.insertRows(
        changes.map(c => ({
          userId: args.userId,
          sourceKeypointId: c.link.sourceKeypointId,
          targetKeypointId: c.keypointId,
          targetItemId: c.itemId,
          path: c.link.path,
          relationClass: c.link.relationClass,
          hops: c.link.hops,
          linkWeight: c.link.weight,
          sourceCount: c.sourceCount,
          deltaS: c.deltaS,
          appliedDelta: c.appliedDelta,
          stabilityBefore: c.stabilityBefore,
          stabilityAfter: c.stabilityAfter,
          dueBefore: c.dueBefore,
          dueAfter: c.dueAfter,
        })),
      );

      return changes.length;
    } catch (error: any) {
      this.logger.error(`GRSR propagation failed: ${error?.message}`);

      return 0;
    }
  }

  /**
   * Phiên ôn GRSR từ các keypoint đến hạn (đã lọc còn câu hỏi). null khi lỗi —
   * nơi gọi quay về cách chọn cũ (hạn sớm nhất trước).
   */
  async session(args: {
    userId: string;
    due: GrsrSessionItem[];
    questionCount: (keypointId: string) => number;
    weights: readonly number[] | null;
    now: Date;
  }): Promise<IGrsrSession | null> {
    try {
      const params = await this.configService.grsrParams();
      const graph = await this.kernelService.graph(params);
      const all = graph ? await this.itemRepository.findAllForUser(args.userId) : [];
      const entitiesByKeypoint = graph
        ? await this.keypointEntityRepository.findEntityIds(all.map(i => i.keypointId))
        : new Map<string, string[]>();

      return buildSession({
        candidates: args.due.map(item => ({
          item,
          questionCount: args.questionCount(item.keypointId),
          periodId: graph
            ? periodOfKeypoint(entitiesByKeypoint.get(item.keypointId) ?? [], graph.periodOf)
            : null,
        })),
        allItems: all as any,
        entitiesByKeypoint,
        kernel: graph?.kernel ?? EMPTY_KERNEL,
        params,
        secondsPerQuestion: await this.secondsPerQuestion(args.userId, params),
        now: args.now,
        weights: args.weights,
      });
    } catch (error: any) {
      this.logger.error(`GRSR session failed: ${error?.message}`);

      return null;
    }
  }

  /** τ̄: tham số admin → trung vị `responseTimeMs` của người học → 18 giây. */
  async secondsPerQuestion(userId: string, params: IGrsrParams): Promise<number> {
    if (params.secondsPerQuestion != null) return params.secondsPerQuestion;
    const times = await this.logRepository.findRecentResponseTimes(
      userId,
      TIME_SAMPLE_WINDOW,
    );
    if (times.length < GRSR_MIN_TIME_SAMPLES) {
      return GRSR_FALLBACK_SECONDS_PER_QUESTION;
    }

    return Math.min(60, Math.max(5, median(times) / 1000));
  }
}
