part of '../../spaced_review.dart';

abstract class ISpacedReviewRepository {
  TaskEither<AppException, SpacedReviewTodayEntity> getToday();

  TaskEither<AppException, Unit> submitAnswers(List<SpacedReviewResultEntity> results);

  /// Lesson questions answered on a practice screen (warm-ups, keypoint quiz):
  /// they enter / update the review schedule; lesson progress is untouched.
  TaskEither<AppException, Unit> recordPracticeAnswers(List<SpacedReviewResultEntity> results);
}
