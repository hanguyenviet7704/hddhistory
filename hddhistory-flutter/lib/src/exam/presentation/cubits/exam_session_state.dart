part of '../../exam.dart';

enum ExamSessionStatus { initial, loading, taking, submitting, result, failure }

@freezed
abstract class ExamSessionState with _$ExamSessionState {
  const factory ExamSessionState({
    @Default(ExamSessionStatus.initial) ExamSessionStatus status,
    ExamPaperEntity? paper,
    String? attemptId,
    @Default(ExamMode.exam) ExamMode mode,
    DateTime? deadline,
    // Seconds left on a timed attempt; null for practice.
    int? remainingSeconds,
    @Default({}) Map<int, ExamAnswerEntity> answers,
    @Default(0) int currentIndex,
    // The last draft save failed (shown as a quiet hint, never blocks work).
    @Default(false) bool saveFailed,
    // The submit was triggered by the clock, not by the student.
    @Default(false) bool timedOut,
    ExamResultEntity? result,
    String? errorMessage,
  }) = _ExamSessionState;

  factory ExamSessionState.initial() => const ExamSessionState();
}

extension ExamSessionStateX on ExamSessionState {
  List<ExamQuestionEntity> get questions => paper?.questions ?? const [];

  ExamQuestionEntity? get currentQuestion {
    final list = questions;
    if (currentIndex < 0 || currentIndex >= list.length) return null;
    return list[currentIndex];
  }

  int get answeredCount {
    var count = 0;
    for (final question in questions) {
      if (answers[question.order]?.isAnswered(question) ?? false) count++;
    }
    return count;
  }

  bool isAnswered(ExamQuestionEntity question) => answers[question.order]?.isAnswered(question) ?? false;

  bool get isTimed => deadline != null;
}
