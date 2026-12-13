part of '../../exam.dart';

enum ExamListStatus { initial, loading, loaded, empty, failure }

@freezed
abstract class ExamListState with _$ExamListState {
  const factory ExamListState({
    @Default(ExamListStatus.initial) ExamListStatus status,
    @Default([]) List<ExamSummaryEntity> exams,
    @Default([]) List<ExamHistoryEntity> history,
    String? errorMessage,
  }) = _ExamListState;

  factory ExamListState.initial() => const ExamListState();
}

extension ExamListStateX on ExamListState {
  ExamSummaryEntity? paperById(String id) {
    for (final exam in exams) {
      if (exam.id == id) return exam;
    }
    return null;
  }

  /// Most recent submitted attempt of [paperId] (history is newest first).
  ExamHistoryEntity? lastAttemptOf(String paperId) {
    for (final attempt in history) {
      if (attempt.paperId == paperId) return attempt;
    }
    return null;
  }
}
