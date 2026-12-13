/**
 * Báo một câu khởi động vừa chấm vào lịch ôn theo câu ("Ôn tập hôm nay").
 *
 * Câu khởi động là câu bài học, nhưng màn khởi động không ghi tiến độ bài
 * học — nên câu chỉ vào lịch ôn qua đây. Chỉ câu trắc nghiệm (một/nhiều đáp
 * án) có `exerciseId` và có đúng/sai; gửi rồi quên, lỗi không làm phiền người
 * học (lần sau làm lại câu vẫn được ghi).
 */
import { recordPracticeAnswers } from '@/lib/actions/practice';
import type { Question } from '@/lib/practice';
import type { WarmUpResult } from '@/lib/practice-scoring';

export function reportPracticeAnswer(question: Question, result: WarmUpResult): void {
  const isChoice = question.type === 'single_choice' || question.type === 'multiple_choice';
  const exerciseId = question.exerciseId?.trim();
  if (!isChoice || !exerciseId) return;
  if (result.type !== 'correct' && result.type !== 'incorrect') return;

  void recordPracticeAnswers([
    {
      questionKey: `ex:${exerciseId}`,
      correct: result.type === 'correct',
      responseTimeMs: result.responseTimeMs,
    },
  ]).catch(() => undefined);
}
