part of '../../exam.dart';

@lazySingleton
class ExamListCubit extends Cubit<ExamListState> with CubitUseCaseHandlerMixin<ExamListState> {
  final GetExamsUseCase _getExamsUseCase;
  final GetMyExamAttemptsUseCase _getMyAttemptsUseCase;

  ExamListCubit(this._getExamsUseCase, this._getMyAttemptsUseCase) : super(ExamListState.initial());

  /// Screen entry: full load with a skeleton, unless data is already on screen.
  Future<void> ensureLoaded() async {
    if (state.status == ExamListStatus.loading) return;
    if (state.status == ExamListStatus.loaded || state.status == ExamListStatus.empty) {
      unawaited(refreshHistory());
      return;
    }
    await load();
  }

  Future<void> load() async {
    await runUseCaseList<ExamSummaryEntity>(
      usecase: () => _getExamsUseCase(unit),
      buildLoadingState: () => state.copyWith(status: ExamListStatus.loading, errorMessage: null),
      onFailure: (error) => emit(state.copyWith(status: ExamListStatus.failure, errorMessage: error)),
      onSuccess: (exams) => emit(
        state.copyWith(
          status: exams.isEmpty ? ExamListStatus.empty : ExamListStatus.loaded,
          exams: exams,
          errorMessage: null,
        ),
      ),
    );
    if (state.status == ExamListStatus.failure) return;
    await refreshHistory();
  }

  /// Pull-to-refresh: keeps the current list on screen while refetching.
  Future<void> refresh() async {
    await runUseCaseList<ExamSummaryEntity>(
      usecase: () => _getExamsUseCase(unit),
      onFailure: (error) {
        // A failed refresh must not wipe a list the reader can already see.
        if (state.exams.isEmpty) emit(state.copyWith(status: ExamListStatus.failure, errorMessage: error));
      },
      onSuccess: (exams) => emit(
        state.copyWith(
          status: exams.isEmpty ? ExamListStatus.empty : ExamListStatus.loaded,
          exams: exams,
          errorMessage: null,
        ),
      ),
    );
    await refreshHistory();
  }

  /// History is secondary: a failure keeps whatever was there and stays silent.
  Future<void> refreshHistory() {
    return runUseCaseList<ExamHistoryEntity>(
      usecase: () => _getMyAttemptsUseCase(unit),
      onFailure: (_) {},
      onSuccess: (history) => emit(state.copyWith(history: history)),
    );
  }
}
