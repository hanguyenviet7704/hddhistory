import { Injectable } from '@nestjs/common';

import { LEARNING_IMPORT_CONFIG } from './learning-import.config';
import { weekWindow } from './learning-import.util';
import { LearningImportJobRepository } from './repository/learning-import-job.repository';

export interface ImportQuota {
  /** Imports allowed per calendar week. */
  limit: number;
  used: number;
  remaining: number;
  /** Next Monday 00:00 -- when `used` goes back to zero. */
  resetsAt: Date;
}

/**
 * How many imports a user has left this week. Every user shares the same
 * weekly allowance; the per-source size/duration limits and the single-flight
 * rule live in the service and the resolvers.
 */
@Injectable()
export class LearningImportQuotaService {
  constructor(private readonly jobRepository: LearningImportJobRepository) {}

  async getQuota(userId: string): Promise<ImportQuota> {
    const limit = LEARNING_IMPORT_CONFIG.quotaPerWeek;
    const { from, to } = weekWindow(new Date());
    const used = await this.jobRepository.countChargedInRange(userId, from, to);

    return {
      limit,
      used,
      remaining: Math.max(0, limit - used),
      resetsAt: to,
    };
  }
}
