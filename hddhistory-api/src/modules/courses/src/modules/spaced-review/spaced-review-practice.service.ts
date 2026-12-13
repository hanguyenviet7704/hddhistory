import { Injectable } from '@nestjs/common';

import { RequestService } from '@base/service/request.service';

import { RecordPracticeAnswersDto } from './dto/spaced-review.dto';
import { ISpacedReviewPracticeResponse } from './interface/spaced-review.interface';
import { SpacedReviewLogContext } from './schema/spaced-review-log.schema';
import { SpacedReviewSubmitService } from './spaced-review-submit.service';
import { IOutsideAnswer } from './spaced-review.planner';
import { choiceQuestionsByExerciseId } from './spaced-review.question-content';
import {
  parseQuestionKey,
  SpacedReviewQuestionSource,
} from './spaced-review.question-key';
import { ContentSource } from '../course-version/content-source.service';

/**
 * POST /spaced-review/practice-answers: câu bài học trả lời ở màn luyện tập
 * (Warm-up, khởi động hằng ngày, quiz keypoint) — những nơi app KHÔNG nộp tiến
 * độ bài học, vì PUT /courses-user-progress/exercises sẽ ghi đè lần đọc xong
 * keypoint bằng điểm quiz. Endpoint này chỉ chạm lịch ôn, không chạm tiến độ.
 *
 * Áp đúng quy tắc 1 + 3 của `recordOutsideAnswers` (context `practice`).
 * Chỉ nhận khoá `ex:<exerciseId>` của câu trắc nghiệm còn hỏi được — tra đúng
 * như phiên "Ôn tập hôm nay" tra (`choiceQuestionsByExerciseId` trên learning
 * item của keypoint, đọc theo tag đang phát hành), nên câu nào vào lịch ở đây
 * thì phiên ôn hiển thị lại được. Khoá lạ, câu luyện đề, câu không phải trắc
 * nghiệm, câu không còn: bỏ qua, không báo lỗi.
 */
@Injectable()
export class SpacedReviewPracticeService {
  constructor(
    private readonly submitService: SpacedReviewSubmitService,
    private readonly contentSource: ContentSource,
    private readonly requestService: RequestService,
  ) {}

  async record(
    dto: RecordPracticeAnswersDto,
  ): Promise<ISpacedReviewPracticeResponse> {
    const userId = this.requestService.user.id.toString();
    const answers = await this.lessonChoiceAnswers(dto.results ?? []);
    if (!answers.length) return { recorded: 0 };

    const { created, reviewed } = await this.submitService.recordOutsideAnswers(
      userId,
      SpacedReviewLogContext.PRACTICE,
      answers,
    );

    return { recorded: created + reviewed };
  }

  /**
   * Kết quả gửi lên → câu trả lời ngoài phiên, chỉ giữ câu bài học trắc nghiệm
   * còn trong nội dung, kèm keypoint/bài/khoá của câu (phiên ôn cần keypoint để
   * đọc lại câu).
   */
  private async lessonChoiceAnswers(
    results: RecordPracticeAnswersDto['results'],
  ): Promise<IOutsideAnswer[]> {
    const exerciseIdOf = new Map<string, string>();
    for (const result of results) {
      const parsed = parseQuestionKey(result?.questionKey);
      if (parsed?.source === SpacedReviewQuestionSource.LESSON) {
        exerciseIdOf.set(result.questionKey, parsed.exerciseId);
      }
    }
    if (!exerciseIdOf.size) return [];

    const located = await this.contentSource.locateExercises([
      ...new Set(exerciseIdOf.values()),
    ]);
    if (!located.size) return [];

    const items =
      await this.contentSource.getLearningItemsByKeypointIdsAcrossVersions(
        [...new Set([...located.values()].map(place => place.keypointId))],
        this.requestService.headers,
      );
    const askable = choiceQuestionsByExerciseId(items);

    const answers: IOutsideAnswer[] = [];
    for (const result of results) {
      const exerciseId = exerciseIdOf.get(result?.questionKey);
      const place = exerciseId ? located.get(exerciseId) : undefined;
      if (!place || !askable.has(exerciseId)) continue;
      answers.push({
        questionKey: result.questionKey,
        correct: result.correct === true,
        responseTimeMs: result.responseTimeMs ?? null,
        keypointId: place.keypointId,
        lessonId: place.lessonId || null,
        courseId: place.courseId || null,
      });
    }

    return answers;
  }
}
