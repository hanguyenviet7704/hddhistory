part of '../../spaced_review.dart';

@freezed
abstract class SpacedReviewTodayEntity with _$SpacedReviewTodayEntity {
  const factory SpacedReviewTodayEntity({
    @Default(0) int dueCount,
    @Default([]) List<SpacedReviewQuestionEntity> questions,
    @Default(0) int estimatedSeconds,
    DateTime? nextDueAt,
  }) = _SpacedReviewTodayEntity;
}

@freezed
abstract class SpacedReviewQuestionEntity with _$SpacedReviewQuestionEntity {
  const factory SpacedReviewQuestionEntity({
    @Default('') String questionKey,
    /// `lesson` or `exam`.
    @Default('') String source,
    @Default('') String keypointId,
    @Default('') String lessonId,
    @Default('') String courseId,
    @Default('') String examPaperId,
    @Default(BaseMultiLanguage()) BaseMultiLanguage title,
    @Default(QuestionEntity()) QuestionEntity question,
  }) = _SpacedReviewQuestionEntity;
}

/// One question's outcome in the session. Every answered question is a review
/// on its own; [responseTimeMs] lets the server tell Easy/Good/Hard apart.
@freezed
abstract class SpacedReviewResultEntity with _$SpacedReviewResultEntity {
  const factory SpacedReviewResultEntity({
    required String questionKey,
    required bool correct,
    int? responseTimeMs,
  }) = _SpacedReviewResultEntity;
}
