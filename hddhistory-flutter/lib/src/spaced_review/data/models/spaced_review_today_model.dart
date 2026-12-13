part of '../../spaced_review.dart';

@freezed
abstract class SpacedReviewTodayModel with _$SpacedReviewTodayModel {
  const factory SpacedReviewTodayModel({
    @Default(0) int dueCount,
    @Default([]) List<SpacedReviewQuestionModel> questions,
    @Default(0) int estimatedSeconds,
    DateTime? nextDueAt,
  }) = _SpacedReviewTodayModel;

  factory SpacedReviewTodayModel.fromJson(Map<String, dynamic> json) => _$SpacedReviewTodayModelFromJson(json);
}

/// One scheduled question: a multiple-choice question the reader has
/// answered before (in a lesson or exam practice) that is now due.
@freezed
abstract class SpacedReviewQuestionModel with _$SpacedReviewQuestionModel {
  const factory SpacedReviewQuestionModel({
    @Default('') String questionKey,
    @Default('') String source,
    @Default('') String keypointId,
    @Default('') String lessonId,
    @Default('') String courseId,
    @Default('') String examPaperId,
    @Default(BaseMultiLanguage()) BaseMultiLanguage title,
    // Server reuses the daily-warm-up exercise shape; exam questions arrive
    // converted to single choice.
    @Default(QuestionModel()) QuestionModel question,
  }) = _SpacedReviewQuestionModel;

  factory SpacedReviewQuestionModel.fromJson(Map<String, dynamic> json) => _$SpacedReviewQuestionModelFromJson(json);
}

extension SpacedReviewTodayModelX on SpacedReviewTodayModel {
  SpacedReviewTodayEntity toEntity() => SpacedReviewTodayEntity(
    dueCount: dueCount,
    questions: questions.map((question) => question.toEntity()).toList(),
    estimatedSeconds: estimatedSeconds,
    nextDueAt: nextDueAt?.toLocal(),
  );
}

extension SpacedReviewQuestionModelX on SpacedReviewQuestionModel {
  SpacedReviewQuestionEntity toEntity() => SpacedReviewQuestionEntity(
    questionKey: questionKey,
    source: source,
    keypointId: keypointId,
    lessonId: lessonId,
    courseId: courseId,
    examPaperId: examPaperId,
    title: title,
    question: question.toEntity(),
  );
}
