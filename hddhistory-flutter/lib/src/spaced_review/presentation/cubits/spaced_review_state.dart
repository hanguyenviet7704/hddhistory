part of '../../spaced_review.dart';

enum SpacedReviewStatus { initial, loading, ready, question, result, completion, failure }

/// Rough time per question, matching the server's session budget (~18 s).
const int _spacedReviewSecondsPerQuestion = 18;

@freezed
abstract class SpacedReviewState with _$SpacedReviewState {
  const factory SpacedReviewState({
    @Default(SpacedReviewStatus.initial) SpacedReviewStatus status,
    @Default(0) int dueCount,
    @Default([]) List<SpacedReviewQuestionEntity> questions,
    DateTime? nextDueAt,
    // The session's renderable questions in play order, and — index for
    // index — the schedule key each one is credited back to.
    @Default([]) List<QuestionEntity> usableQuestions,
    @Default([]) List<String> questionKeys,
    @Default(0) int currentQuestionIndex,
    @Default([]) List<DailyWarmUpAnswerResultEntity> results,
    // Index for index with [results]: ms from the question appearing to Check.
    @Default([]) List<int> responseTimesMs,
    DateTime? questionShownAt,
    DailyWarmUpAnswerResultEntity? latestResult,
    @Default(-1) int selectedAnswerIndex,
    @Default({}) Set<int> selectedAnswersIndices,
    @Default([]) List<int> orderedOptionIds,
    @Default({}) Map<int, int> placedOptionIds,
    @Default({}) Set<int> selectedWordIndices,
    String? errorMessage,
  }) = _SpacedReviewState;

  factory SpacedReviewState.initial() => const SpacedReviewState();
}

extension SpacedReviewStateX on SpacedReviewState {
  /// Home card gate: something is due AND at least one question can render.
  bool get hasReviewAvailable => usableQuestions.isNotEmpty;

  /// Questions in today's session (the server caps it at 10).
  int get sessionQuestionCount => usableQuestions.length;

  /// "khoảng N phút" on the Home card — never less than one minute.
  int get sessionMinutes => sessionQuestionCount == 0 ? 0 : (sessionQuestionCount * _spacedReviewSecondsPerQuestion / 60).ceil();

  bool get isInSession => status == SpacedReviewStatus.question || status == SpacedReviewStatus.result;

  QuestionEntity? get currentQuestion {
    if (currentQuestionIndex < 0 || currentQuestionIndex >= usableQuestions.length) return null;
    return usableQuestions[currentQuestionIndex];
  }

  bool get isFinalQuestion => usableQuestions.isNotEmpty && currentQuestionIndex >= usableQuestions.length - 1;

  /// Neutral (no-correct-answer) questions count as remembered: there was
  /// nothing to get wrong.
  int get correctCount => results.where((result) => result.type != DailyWarmUpAnswerResultType.incorrect).length;

  bool get canCheckCurrentQuestion {
    final question = currentQuestion;
    if (question == null || latestResult != null) return false;

    return switch (question.typedPayload) {
      QuestionSingleChoicePayloadEntity() || QuestionSingleChoiceNoCorrectAnswerPayloadEntity() => selectedAnswerIndex >= 0,
      QuestionMultipleChoicePayloadEntity() => selectedAnswersIndices.isNotEmpty,
      QuestionDragAndDropPayloadEntity(:final answers) => placedOptionIds.length == answers.length && answers.isNotEmpty,
      QuestionArrangeTheSequencePayloadEntity(:final answers) => orderedOptionIds.length == answers.length && answers.isNotEmpty,
      QuestionCuesPlacementPayloadEntity() => placedOptionIds.isNotEmpty,
      QuestionStressPlacementPayloadEntity() => selectedWordIndices.isNotEmpty,
      _ => false,
    };
  }

  /// One result per question answered so far. Each answered question is its
  /// own review, so quitting halfway still credits everything answered;
  /// unanswered questions stay due.
  List<SpacedReviewResultEntity> get answeredResults => [
    for (var i = 0; i < results.length && i < questionKeys.length; i++)
      SpacedReviewResultEntity(
        questionKey: questionKeys[i],
        correct: results[i].type != DailyWarmUpAnswerResultType.incorrect,
        responseTimeMs: i < responseTimesMs.length ? responseTimesMs[i] : null,
      ),
  ];

  /// Projects the session into a [DailyWarmUpState] so the daily-warm-up
  /// player widgets (progress dots, answer bodies, result sheet) are reused
  /// as-is — the same trick `WarmUpState.asDailyWarmUpState` uses.
  DailyWarmUpState get asDailyWarmUpState => DailyWarmUpState(
    status: switch (status) {
      SpacedReviewStatus.result => DailyWarmUpStatus.result,
      _ => DailyWarmUpStatus.question,
    },
    usableQuestions: usableQuestions,
    currentQuestionIndex: currentQuestionIndex,
    results: results,
    latestResult: latestResult,
    selectedAnswerIndex: selectedAnswerIndex,
    selectedAnswersIndices: selectedAnswersIndices,
    orderedOptionIds: orderedOptionIds,
    placedOptionIds: placedOptionIds,
    selectedWordIndices: selectedWordIndices,
  );
}
