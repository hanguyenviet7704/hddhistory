part of '../../exam.dart';

class StartExamAttemptParams {
  const StartExamAttemptParams({required this.paperId, required this.mode});

  final String paperId;
  final ExamMode mode;
}

class ExamAnswersParams {
  const ExamAnswersParams({required this.attemptId, required this.answers});

  final String attemptId;
  final List<ExamAnswerEntity> answers;
}

@lazySingleton
class GetExamsUseCase implements BaseUseCase<Unit, List<ExamSummaryEntity>> {
  final IExamRepository _repository;

  GetExamsUseCase(this._repository);

  @override
  TaskEither<AppException, List<ExamSummaryEntity>> call(Unit _) => _repository.getExams();
}

@lazySingleton
class GetExamPaperUseCase implements BaseUseCase<String, ExamPaperEntity> {
  final IExamRepository _repository;

  GetExamPaperUseCase(this._repository);

  @override
  TaskEither<AppException, ExamPaperEntity> call(String id) => _repository.getExam(id);
}

@lazySingleton
class StartExamAttemptUseCase implements BaseUseCase<StartExamAttemptParams, ExamAttemptEntity> {
  final IExamRepository _repository;

  StartExamAttemptUseCase(this._repository);

  @override
  TaskEither<AppException, ExamAttemptEntity> call(StartExamAttemptParams params) => _repository.startAttempt(params.paperId, params.mode);
}

@lazySingleton
class SaveExamAnswersUseCase implements BaseUseCase<ExamAnswersParams, Unit> {
  final IExamRepository _repository;

  SaveExamAnswersUseCase(this._repository);

  @override
  TaskEither<AppException, Unit> call(ExamAnswersParams params) => _repository.saveAnswers(params.attemptId, params.answers);
}

@lazySingleton
class SubmitExamAttemptUseCase implements BaseUseCase<ExamAnswersParams, ExamResultEntity> {
  final IExamRepository _repository;

  SubmitExamAttemptUseCase(this._repository);

  @override
  TaskEither<AppException, ExamResultEntity> call(ExamAnswersParams params) => _repository.submit(params.attemptId, params.answers);
}

@lazySingleton
class GetExamResultUseCase implements BaseUseCase<String, ExamResultEntity> {
  final IExamRepository _repository;

  GetExamResultUseCase(this._repository);

  @override
  TaskEither<AppException, ExamResultEntity> call(String attemptId) => _repository.getAttemptResult(attemptId);
}

@lazySingleton
class GetMyExamAttemptsUseCase implements BaseUseCase<Unit, List<ExamHistoryEntity>> {
  final IExamRepository _repository;

  GetMyExamAttemptsUseCase(this._repository);

  @override
  TaskEither<AppException, List<ExamHistoryEntity>> call(Unit _) => _repository.getMyAttempts();
}
