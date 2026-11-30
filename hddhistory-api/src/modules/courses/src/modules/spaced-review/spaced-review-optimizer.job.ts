import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { optimizeWeights } from './fsrs/fsrs-optimizer';
import { SpacedReviewLogRepository } from './repository/spaced-review-log.repository';
import { SpacedReviewUserParamsRepository } from './repository/spaced-review-user-params.repository';
import { SpacedReviewConfigService } from './spaced-review-config.service';

/**
 * Hằng đêm: người nào đủ số lần ôn đã ghi log thì tối ưu lại trọng số FSRS
 * riêng (fsrs-rs qua @open-spaced-repetition/binding, chạy native, không
 * Python). Tắt mặc định (`optimizeEnabled`). Một người lỗi không chặn người khác.
 */
@Injectable()
export class SpacedReviewOptimizerJob {
  private readonly logger = new Logger(SpacedReviewOptimizerJob.name);
  private running = false;

  constructor(
    private readonly configService: SpacedReviewConfigService,
    private readonly logRepository: SpacedReviewLogRepository,
    private readonly userParamsRepository: SpacedReviewUserParamsRepository,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async nightly(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const config = await this.configService.current();
      if (!config.optimizeEnabled) return;
      await this.runOnce(config.minReviewsForOptimize);
    } catch (error: any) {
      this.logger.error(`FSRS optimizer run failed: ${error?.message}`);
    } finally {
      this.running = false;
    }
  }

  async runOnce(minReviews: number): Promise<number> {
    const users = await this.logRepository.findUsersWithAtLeast(minReviews);
    let fitted = 0;
    for (const userId of users) {
      if (await this.optimizeUser(userId)) fitted += 1;
    }
    this.logger.log(`FSRS optimizer: ${fitted}/${users.length} users fitted`);

    return fitted;
  }

  private async optimizeUser(userId: string): Promise<boolean> {
    const rows = await this.logRepository.findByUser(userId);
    const correctRate = rows.length
      ? rows.filter(row => row.correct).length / rows.length
      : 0;
    const stats = { reviewCount: rows.length, correctRate, fittedAt: new Date() };
    try {
      const weights = await optimizeWeights(rows);
      if (weights.length !== 21 || weights.some(w => !Number.isFinite(w))) {
        throw new Error(`unexpected weights (${weights.length})`);
      }
      await this.userParamsRepository.upsertResult(userId, {
        ...stats,
        weights,
        error: null,
      });

      return true;
    } catch (error: any) {
      // Giữ trọng số cũ (nếu có), chỉ ghi số liệu + lỗi.
      await this.userParamsRepository.upsertResult(userId, {
        ...stats,
        error: String(error?.message ?? error),
      });

      return false;
    }
  }
}
