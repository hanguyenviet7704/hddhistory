import { Injectable } from '@nestjs/common';

import { RequestService } from '@base/service/request.service';

import {
  ISpacedReviewKeypoint,
  ISpacedReviewTodayResponse,
} from './interface/spaced-review.interface';
import { SpacedReviewItemRepository } from './repository/spaced-review-item.repository';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import {
  MAX_QUESTIONS_PER_KEYPOINT,
  pickRandom,
  SpacedReviewSessionService,
} from './spaced-review-session.service';
import {
  addDays,
  firstReviewAt,
  NO_QUESTION_PARK_DAYS,
} from './spaced-review.schedule';
import { ContentSource } from '../course-version/content-source.service';
import { LearningItemType } from '../learning-item/enum/learning-item.enum';
import { ExerciseInput } from '../learning-item/interface/learning-item.interface';
import { UserProgressRepository } from '../progress/src/modules/user-progress/repository/user-progress.repository';

/**
 * Lấy rộng hơn số cần dùng để còn chỗ bỏ qua keypoint không có câu hỏi ôn mà
 * vẫn đủ phiên — chỉ là số dòng lịch đọc lên, không phải nội dung.
 */
const DUE_WINDOW = 30;

type Doc = Record<string, any>;

@Injectable()
export class SpacedReviewService {
  constructor(
    private readonly spacedReviewItemRepository: SpacedReviewItemRepository,
    private readonly userProgressRepository: UserProgressRepository,
    private readonly contentSource: ContentSource,
    private readonly requestService: RequestService,
    private readonly sessionService: SpacedReviewSessionService,
    private readonly configService: SpacedReviewConfigService,
  ) {}

  private get userId(): string {
    return this.requestService.user.id.toString();
  }

  async getToday(): Promise<ISpacedReviewTodayResponse> {
    const userId = this.userId;
    // Nạp lại config (≤10 s cache) để đồng hồ test đổi trên admin có hiệu lực.
    await this.configService.current();
    const now = new Date();

    await this.syncFromProgress(userId);

    const due = await this.spacedReviewItemRepository.findDue(
      userId,
      now,
      DUE_WINDOW,
    );
    if (!due.length) {
      return {
        dueCount: 0,
        keypoints: [],
        nextDueAt: await this.spacedReviewItemRepository.findNextDueAt(userId),
      };
    }

    const dueKeypointIds = due.map(item => item.keypointId);
    const questionsByKeypoint = await this.reviewQuestionsByKeypoint(
      dueKeypointIds,
    );

    // Keypoint đến hạn mà không có câu nào để hỏi thì không ôn được; để yên
    // thì nó nằm mãi đầu hàng đợi (hạn sớm nhất) và lần nào cũng phải bỏ qua.
    const unaskable = dueKeypointIds.filter(
      id => !questionsByKeypoint.get(id)?.length,
    );
    await this.spacedReviewItemRepository.postpone(
      userId,
      unaskable,
      addDays(now, NO_QUESTION_PARK_DAYS),
    );

    const chosen = await this.sessionService.choose(
      userId,
      due.filter(item => questionsByKeypoint.get(item.keypointId)?.length),
      id => questionsByKeypoint.get(id)?.length ?? 0,
      now,
    );
    const session = chosen.items;

    const titles = await this.keypointTitles(
      session.map(item => item.keypointId),
    );

    const keypoints: ISpacedReviewKeypoint[] = session.map(item => ({
      keypointId: item.keypointId,
      lessonId: item.lessonId ?? '',
      courseId: item.courseId ?? '',
      title: titles.get(item.keypointId) ?? {},
      questions: pickRandom(
        questionsByKeypoint.get(item.keypointId) ?? [],
        MAX_QUESTIONS_PER_KEYPOINT,
      ),
    }));

    return {
      // Đếm SAU khi đã lùi các keypoint không hỏi được, nên chúng không có ở đây.
      dueCount: await this.spacedReviewItemRepository.countDue(userId, now),
      keypoints,
      nextDueAt: null,
      // Chỉ có dưới lịch GRSR (trường thêm, app cũ bỏ qua).
      ...(chosen.budgetSeconds != null
        ? {
            budgetSeconds: chosen.budgetSeconds,
            estimatedSeconds: chosen.estimatedSeconds,
          }
        : {}),
    };
  }

  /** Thêm lịch cho mọi keypoint đã qua mà chưa có lịch. */
  private async syncFromProgress(userId: string): Promise<void> {
    const [passed, known] = await Promise.all([
      this.userProgressRepository.findPassedKeypoints(userId),
      this.spacedReviewItemRepository.findKeypointIds(userId),
    ]);
    const knownIds = new Set(known);
    const now = new Date();

    await this.spacedReviewItemRepository.insertMissing(
      passed
        .filter(row => !knownIds.has(row.keypointId))
        .map(row => ({
          userId,
          keypointId: row.keypointId,
          lessonId: row.lessonId,
          courseId: row.courseId,
          dueAt: firstReviewAt(row.submittedAt ?? now),
        })),
    );
  }

  /**
   * Câu hỏi ôn = các câu admin đã gắn `isDailyWarmUp` (đúng nguồn Warm-up đang
   * dùng), đọc theo tag đang phát hành của từng khoá.
   *
   * Lọc loại item bằng `LearningItemType` chứ không qua `warmUpQuestionsOf`:
   * hàm đó so với `'EXERCISE'` viết hoa, còn item lưu `'exercise'`.
   */
  private async reviewQuestionsByKeypoint(
    keypointIds: string[],
  ): Promise<Map<string, ExerciseInput[]>> {
    const items =
      await this.contentSource.getLearningItemsByKeypointIdsAcrossVersions(
        keypointIds,
        this.requestService.headers,
      );

    const byKeypoint = new Map<string, ExerciseInput[]>();
    const exercises = items
      .filter(
        (item: Doc) =>
          String(item.type ?? '').toLowerCase() === LearningItemType.EXERCISE,
      )
      .sort((a: Doc, b: Doc) => Number(a.index ?? 0) - Number(b.index ?? 0));

    for (const item of exercises) {
      const keypointId = String(item.keypointId ?? '');
      if (!keypointId) continue;
      const questions = ((item.questions ?? []) as Doc[]).filter(
        question => question?.isDailyWarmUp,
      ) as ExerciseInput[];
      if (!questions.length) continue;
      byKeypoint.set(keypointId, [
        ...(byKeypoint.get(keypointId) ?? []),
        ...questions,
      ]);
    }

    return byKeypoint;
  }

  private async keypointTitles(
    keypointIds: string[],
  ): Promise<Map<string, Doc>> {
    const briefs = await this.contentSource.getKeypointBriefsAcrossVersions(
      keypointIds,
      this.requestService.headers,
    );

    return new Map(
      briefs.map(brief => [String(brief._id), (brief.title ?? {}) as Doc]),
    );
  }
}
