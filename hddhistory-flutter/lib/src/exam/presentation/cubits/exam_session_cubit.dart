part of '../../exam.dart';

/// One exam attempt, from opening the paper to reading the solutions.
///
/// A singleton like the app's other cubits, so [open] and [openResult] always
/// start from a clean state rather than trusting whatever the last attempt left.
@lazySingleton
class ExamSessionCubit extends Cubit<ExamSessionState> with CubitUseCaseHandlerMixin<ExamSessionState> {
  final GetExamPaperUseCase _getPaperUseCase;
  final StartExamAttemptUseCase _startAttemptUseCase;
  final SaveExamAnswersUseCase _saveAnswersUseCase;
  final SubmitExamAttemptUseCase _submitUseCase;
  final GetExamResultUseCase _getResultUseCase;

  ExamSessionCubit(
    this._getPaperUseCase,
    this._startAttemptUseCase,
    this._saveAnswersUseCase,
    this._submitUseCase,
    this._getResultUseCase,
  ) : super(ExamSessionState.initial());

  static const Duration _autosaveDelay = Duration(milliseconds: 1500);

  Timer? _ticker;
  Timer? _autosaveTimer;
  bool _dirty = false;
  bool _saving = false;

  // -------------------------------------------------------------- opening

  /// Loads the paper and starts the attempt — or resumes the unfinished one:
  /// the server hands back the saved answers and the ORIGINAL deadline.
  Future<void> open({required String paperId, required ExamMode mode}) async {
    _stopTimers();
    _dirty = false;
    emit(const ExamSessionState(status: ExamSessionStatus.loading));

    ExamPaperEntity? paper;
    String? failure;
    await runUseCase<ExamPaperEntity>(
      usecase: () => _getPaperUseCase(paperId),
      onFailure: (error) => failure = error,
      onSuccess: (data) => paper = data,
    );
    if (paper == null) {
      emit(ExamSessionState(status: ExamSessionStatus.failure, errorMessage: failure));
      return;
    }

    await runUseCase<ExamAttemptEntity>(
      usecase: () => _startAttemptUseCase(StartExamAttemptParams(paperId: paperId, mode: mode)),
      onFailure: (error) => emit(ExamSessionState(status: ExamSessionStatus.failure, errorMessage: error)),
      onSuccess: (attempt) {
        // Resuming a submitted attempt is not possible; the server never returns one.
        final deadline = attempt.mode == ExamMode.exam ? attempt.deadline : null;
        emit(
          ExamSessionState(
            status: ExamSessionStatus.taking,
            paper: paper,
            attemptId: attempt.attemptId,
            mode: attempt.mode,
            deadline: deadline,
            remainingSeconds: deadline == null ? null : _secondsUntil(deadline),
            answers: {for (final answer in attempt.answers) answer.order: answer},
          ),
        );
        if (deadline != null) _startTicker();
      },
    );
  }

  /// Opens a finished attempt's result (from history). No-op when that result
  /// is already on screen, e.g. right after submitting.
  Future<void> openResult(String attemptId) async {
    if (state.status == ExamSessionStatus.result && state.result?.attemptId == attemptId) return;
    _stopTimers();
    emit(const ExamSessionState(status: ExamSessionStatus.loading));
    await runUseCase<ExamResultEntity>(
      usecase: () => _getResultUseCase(attemptId),
      onFailure: (error) => emit(ExamSessionState(status: ExamSessionStatus.failure, errorMessage: error)),
      onSuccess: (result) {
        if (result.questions.isEmpty) {
          // An attempt that is still in progress comes back without solutions.
          emit(const ExamSessionState(status: ExamSessionStatus.failure));
          return;
        }
        emit(ExamSessionState(status: ExamSessionStatus.result, result: result, attemptId: attemptId));
      },
    );
  }

  // -------------------------------------------------------------- answering

  void goTo(int index) {
    if (state.status != ExamSessionStatus.taking) return;
    if (index < 0 || index >= state.questions.length || index == state.currentIndex) return;
    emit(state.copyWith(currentIndex: index));
  }

  void next() => goTo(state.currentIndex + 1);

  void previous() => goTo(state.currentIndex - 1);

  /// Tapping the chosen option again clears the answer.
  void selectChoice(ExamQuestionEntity question, String key) {
    if (state.status != ExamSessionStatus.taking) return;
    final current = state.answers[question.order] ?? ExamAnswerEntity(order: question.order);
    final updated = current.withChoice(current.choice == key ? null : key);
    _putAnswer(updated);
  }

  /// Tapping the value a statement already has clears it (a blank is allowed).
  void setStatement(ExamQuestionEntity question, String key, bool value) {
    if (state.status != ExamSessionStatus.taking) return;
    final current = state.answers[question.order] ?? ExamAnswerEntity(order: question.order);
    final updated = current.withStatement(key, current.statements[key] == value ? null : value);
    _putAnswer(updated);
  }

  void _putAnswer(ExamAnswerEntity answer) {
    final next = Map<int, ExamAnswerEntity>.from(state.answers)..[answer.order] = answer;
    emit(state.copyWith(answers: next));
    _dirty = true;
    _autosaveTimer?.cancel();
    _autosaveTimer = Timer(_autosaveDelay, _saveDraft);
  }

  // -------------------------------------------------------------- draft save

  /// Writes any unsaved answers now. Called on leaving the screen and when the
  /// app goes to the background, where the debounce timer may never fire.
  Future<void> flushDraft() async {
    _autosaveTimer?.cancel();
    if (_dirty) await _saveDraft();
  }

  Future<void> _saveDraft() async {
    final attemptId = state.attemptId;
    if (attemptId == null || !_dirty || _saving || state.status != ExamSessionStatus.taking) return;
    _saving = true;
    _dirty = false;
    await runUseCaseVoid(
      usecase: () => _saveAnswersUseCase(ExamAnswersParams(attemptId: attemptId, answers: state.answers.values.toList())),
      onFailure: (_) {
        // Keep the work and try again with the next change or on submit.
        _dirty = true;
        if (!isClosed) emit(state.copyWith(saveFailed: true));
      },
      onSuccess: () {
        if (!isClosed && state.saveFailed) emit(state.copyWith(saveFailed: false));
      },
    );
    _saving = false;
    // An answer changed while the request was in flight.
    if (_dirty && !isClosed) _autosaveTimer = Timer(_autosaveDelay, _saveDraft);
  }

  // -------------------------------------------------------------- submitting

  /// Grades the attempt. [timedOut] marks a submit fired by the clock.
  ///
  /// The final answers travel in the submit body, so a draft save that never
  /// landed cannot cost the student anything.
  Future<void> submit({bool timedOut = false}) async {
    final attemptId = state.attemptId;
    if (attemptId == null || state.status == ExamSessionStatus.submitting || state.status == ExamSessionStatus.result) return;
    _stopTimers();
    emit(state.copyWith(status: ExamSessionStatus.submitting, timedOut: timedOut, errorMessage: null));
    await runUseCase<ExamResultEntity>(
      usecase: () => _submitUseCase(ExamAnswersParams(attemptId: attemptId, answers: state.answers.values.toList())),
      onFailure: (error) {
        // Back to the paper with everything intact; the page offers a retry.
        emit(state.copyWith(status: ExamSessionStatus.taking, errorMessage: error));
        if (state.timedOut) {
          // The clock already ran out: retry on its own rather than stranding the student.
          Timer(const Duration(seconds: 3), () {
            if (!isClosed && state.status == ExamSessionStatus.taking && state.timedOut) unawaited(submit(timedOut: true));
          });
        } else if (state.deadline != null) {
          _startTicker();
        }
      },
      onSuccess: (result) => emit(state.copyWith(status: ExamSessionStatus.result, result: result, errorMessage: null)),
    );
  }

  /// Leaving the paper: stop the clock display and save what is there.
  /// State stays as is — the result screen may be about to read it.
  Future<void> leave() async {
    _ticker?.cancel();
    _ticker = null;
    await flushDraft();
  }

  // -------------------------------------------------------------- timer

  int _secondsUntil(DateTime deadline) {
    final seconds = (deadline.difference(DateTime.now()).inMilliseconds / 1000).ceil();
    return seconds < 0 ? 0 : seconds;
  }

  void _startTicker() {
    _ticker?.cancel();
    _tick();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  /// The app came back to the foreground: timers may have been suspended, so
  /// re-read the clock now instead of waiting for the next tick.
  void syncClock() => _tick();

  void _tick() {
    final deadline = state.deadline;
    if (deadline == null || state.status != ExamSessionStatus.taking) return;
    final remaining = _secondsUntil(deadline);
    if (remaining != state.remainingSeconds) emit(state.copyWith(remainingSeconds: remaining));
    if (remaining <= 0) {
      _ticker?.cancel();
      _ticker = null;
      unawaited(submit(timedOut: true));
    }
  }

  void _stopTimers() {
    _ticker?.cancel();
    _ticker = null;
    _autosaveTimer?.cancel();
    _autosaveTimer = null;
  }

  @override
  Future<void> close() {
    _stopTimers();
    return super.close();
  }
}
