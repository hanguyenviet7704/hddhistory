part of '../../spaced_review.dart';

enum ReviewPlayerAnswerResultType { correct, incorrect, neutral, unsupported }

extension ReviewPlayerAnswerResultTypeX on ReviewPlayerAnswerResultType {
  String get trackingName {
    return switch (this) {
      ReviewPlayerAnswerResultType.correct => 'correct',
      ReviewPlayerAnswerResultType.incorrect => 'incorrect',
      ReviewPlayerAnswerResultType.neutral => 'neutral',
      ReviewPlayerAnswerResultType.unsupported => 'unsupported',
    };
  }
}

@freezed
abstract class ReviewPlayerAnswerResultEntity with _$ReviewPlayerAnswerResultEntity {
  const factory ReviewPlayerAnswerResultEntity({
    @Default(0) int questionId,
    @Default(0) int questionIndex,
    @Default(QuestionTypeEnum.singleChoice) QuestionTypeEnum questionType,
    @Default(FormDragDropType.textGapFilling) FormDragDropType questionForm,
    @Default(ReviewPlayerAnswerResultType.unsupported) ReviewPlayerAnswerResultType type,
    @Default(false) bool isCorrect,
    @Default([]) List<int> selectedIndices,
    @Default([]) List<int> correctIndices,
    @Default([]) List<int> selectedOptionIds,
    @Default([]) List<int> correctOptionIds,
  }) = _ReviewPlayerAnswerResultEntity;
}

/// Right/wrong for the review schedule; null when the answer has no verdict
/// (an opinion question without a correct option, an unsupported type).
bool? reviewPlayerVerdict(ReviewPlayerAnswerResultEntity result) => switch (result.type) {
  ReviewPlayerAnswerResultType.correct => true,
  ReviewPlayerAnswerResultType.incorrect => false,
  _ => null,
};
