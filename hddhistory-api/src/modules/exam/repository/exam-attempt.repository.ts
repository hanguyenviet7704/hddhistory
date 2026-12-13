import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';

import { AbstractRepository } from '@base/database/mongodb/abstract.repository';

import { ExamAttemptMode, ExamAttemptStatus } from '../enum/exam.enum';
import { ExamAttempt } from '../schema/exam-attempt.schema';

@Injectable()
export class ExamAttemptRepository extends AbstractRepository<ExamAttempt> {
  protected readonly logger = new Logger(ExamAttemptRepository.name);

  constructor(
    @InjectModel(ExamAttempt.name) model: Model<ExamAttempt>,
    @InjectConnection() connection: Connection,
  ) {
    super(model, connection);
  }

  async findInProgress(userId: string, paperId: string, mode: ExamAttemptMode) {
    return this.model
      .findOne({
        userId,
        paperId,
        mode,
        status: ExamAttemptStatus.IN_PROGRESS,
      })
      .sort({ createdAt: -1 })
      .lean();
  }

  async findOwned(userId: string, attemptId: string) {
    return this.model.findOne({ _id: attemptId, userId }).lean();
  }

  async findMine(userId: string, limit = 50) {
    return this.model
      .find({ userId, status: ExamAttemptStatus.SUBMITTED })
      .select('paperId mode score maxScore submittedAt durationSec wrongOrders')
      .sort({ submittedAt: -1 })
      .limit(limit)
      .lean();
  }

  async saveAnswers(userId: string, attemptId: string, answers: unknown[]) {
    return this.model
      .findOneAndUpdate(
        { _id: attemptId, userId, status: ExamAttemptStatus.IN_PROGRESS },
        { $set: { answers, updatedAt: new Date() } },
        { new: true },
      )
      .lean();
  }

  /** Atomic: only the first submit wins, a retry sees the stored result. */
  async markSubmitted(
    userId: string,
    attemptId: string,
    patch: Partial<ExamAttempt>,
  ) {
    return this.model
      .findOneAndUpdate(
        { _id: attemptId, userId, status: ExamAttemptStatus.IN_PROGRESS },
        {
          $set: {
            ...patch,
            status: ExamAttemptStatus.SUBMITTED,
            submittedAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean();
  }
}
