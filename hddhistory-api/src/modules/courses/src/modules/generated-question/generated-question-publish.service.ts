import { Injectable } from '@nestjs/common';

import { ReviewTargetRepository } from './repository/review-target.repository';
import { GeneratedQuestion } from './schema/generated-question.schema';
import {
  nextQuestionNumber,
  toReviewQuestion,
} from './util/review-question.mapper';

/**
 * Đăng một câu đã duyệt thành câu hỏi ôn bình thường của keypoint: thêm vào
 * `questions[]` của item bài tập (tạo item nếu keypoint chưa có), với
 * `isDailyWarmUp: true` — đúng nguồn phiên ôn và Warm-up đang đọc.
 *
 * Idempotent: `exerciseId` = `_id` câu sinh; đã có ở item nào thì trả item đó.
 *
 * Lưu ý nội dung có phiên bản: phiên ôn đọc keypoint của khoá đã gắn tag ở bản
 * phát hành (snapshot), nên với khoá đó câu mới tới người học sau lần phát
 * hành tag kế tiếp — giống mọi chỉnh sửa nội dung khác của admin.
 */
@Injectable()
export class GeneratedQuestionPublishService {
  constructor(private readonly targetRepository: ReviewTargetRepository) {}

  async publish(
    question: GeneratedQuestion,
    keypointId: string,
  ): Promise<{ learningItemId: string; exerciseId: string }> {
    const exerciseId = String(question._id);

    const already = await this.targetRepository.findItemWithExercise(exerciseId);
    if (already) {
      return { learningItemId: String(already._id), exerciseId };
    }

    const item = await this.targetRepository.findOrCreateExerciseItem(
      keypointId,
    );
    await this.targetRepository.pushQuestionOnce(
      item._id,
      toReviewQuestion(question, {
        id: nextQuestionNumber(item.questions ?? []),
        keypointId,
      }),
    );

    return { learningItemId: String(item._id), exerciseId };
  }
}
