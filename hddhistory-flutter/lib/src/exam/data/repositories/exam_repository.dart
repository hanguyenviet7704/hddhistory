part of '../../exam.dart';

@LazySingleton(as: IExamRepository)
class ExamRepository with RestfulRequestHandlerMixin implements IExamRepository {
  final ExamApi _api;

  ExamRepository(this._api);

  static Map<String, dynamic> _answersBody(List<ExamAnswerEntity> answers) => {
    'answers': [
      for (final answer in answers)
        {
          'order': answer.order,
          if (answer.choice != null) 'choice': answer.choice,
          if (answer.statements.isNotEmpty) 'statements': answer.statements,
        },
    ],
  };

  // Load errors are drawn by the screens themselves (retry card), so the
  // repository stays quiet; only the submit toasts the server's message.
  @override
  TaskEither<AppException, List<ExamSummaryEntity>> getExams() {
    return callApiListWithTransform<ExamSummaryModel, ExamSummaryEntity>(
      apiCall: () => _api.getExams(),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    );
  }

  @override
  TaskEither<AppException, ExamPaperEntity> getExam(String id) {
    return callApiWithTransform<ExamPaperModel, ExamPaperEntity>(
      apiCall: () => _api.getExam(id),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    );
  }

  @override
  TaskEither<AppException, ExamAttemptEntity> startAttempt(String paperId, ExamMode mode) {
    return callApiWithTransform<ExamAttemptModel, ExamAttemptEntity>(
      apiCall: () => _api.startAttempt(paperId, {'mode': mode.apiValue}),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    );
  }

  @override
  TaskEither<AppException, Unit> saveAnswers(String attemptId, List<ExamAnswerEntity> answers) {
    return callApiCustom<void>(
      apiCall: () => _api.saveAnswers(attemptId, _answersBody(answers)),
      enableErrorMessages: false,
    ).map((_) => unit);
  }

  @override
  TaskEither<AppException, ExamResultEntity> submit(String attemptId, List<ExamAnswerEntity> answers) {
    return callApiWithTransform<ExamResultModel, ExamResultEntity>(
      apiCall: () => _api.submit(attemptId, _answersBody(answers)),
      transform: (model) => model.toEntity(),
    );
  }

  @override
  TaskEither<AppException, ExamResultEntity> getAttemptResult(String attemptId) {
    return callApiWithTransform<ExamResultModel, ExamResultEntity>(
      apiCall: () => _api.getAttemptResult(attemptId),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    );
  }

  @override
  TaskEither<AppException, List<ExamHistoryEntity>> getMyAttempts() {
    return callApiListWithTransform<ExamHistoryModel, ExamHistoryEntity>(
      apiCall: () => _api.getMyAttempts(),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    );
  }
}
