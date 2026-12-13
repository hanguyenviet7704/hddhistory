part of '../../spaced_review.dart';

/// Reports lesson questions answered OUTSIDE the lesson and outside the
/// "Ôn tập hôm nay" session — the daily warm-up, the roadmap warm-up, the
/// keypoint practice quiz — to `POST /spaced-review/practice-answers`.
///
/// Those screens never file lesson progress (`PUT /courses-user-progress/exercises`
/// would overwrite the keypoint's read completion with quiz scores), so without
/// this the per-question review schedule never learns about them. The server
/// only touches the schedule, applies the same first-answer / wrong-again rules
/// as a lesson answer, and ignores keys it cannot schedule.
///
/// Callers fire and forget: a lost report only means the question is not
/// scheduled yet, never worth disturbing the quiz for.
@lazySingleton
class RecordPracticeAnswersUseCase implements BaseUseCase<List<SpacedReviewResultEntity>, Unit> {
  final ISpacedReviewRepository _repository;

  RecordPracticeAnswersUseCase(this._repository);

  @override
  TaskEither<AppException, Unit> call(List<SpacedReviewResultEntity> results) {
    if (results.isEmpty) return TaskEither.right(unit);
    return _repository.recordPracticeAnswers(results);
  }
}

/// The schedule entry for one graded practice answer, or null when the
/// question cannot be scheduled: only single/multiple choice questions that
/// carry their lesson `exerciseId` and got a right/wrong verdict (a
/// no-correct-answer opinion question has no verdict — pass `correct: null`).
SpacedReviewResultEntity? practiceReviewResult(
  QuestionEntity question, {
  required bool? correct,
  DateTime? shownAt,
}) {
  final isChoice = question.type == QuestionTypeEnum.singleChoice || question.type == QuestionTypeEnum.multipleChoice;
  final exerciseId = question.exerciseId.trim();
  if (!isChoice || exerciseId.isEmpty || correct == null) return null;

  return SpacedReviewResultEntity(
    questionKey: 'ex:$exerciseId',
    correct: correct,
    responseTimeMs: shownAt == null ? null : DateTime.now().difference(shownAt).inMilliseconds.clamp(0, 3600000),
  );
}
