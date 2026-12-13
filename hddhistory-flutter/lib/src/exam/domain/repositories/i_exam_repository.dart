part of '../../exam.dart';

abstract class IExamRepository {
  TaskEither<AppException, List<ExamSummaryEntity>> getExams();

  TaskEither<AppException, ExamPaperEntity> getExam(String id);

  /// Starts an attempt, or resumes the unfinished one (the server decides).
  TaskEither<AppException, ExamAttemptEntity> startAttempt(String paperId, ExamMode mode);

  TaskEither<AppException, Unit> saveAnswers(String attemptId, List<ExamAnswerEntity> answers);

  TaskEither<AppException, ExamResultEntity> submit(String attemptId, List<ExamAnswerEntity> answers);

  TaskEither<AppException, ExamResultEntity> getAttemptResult(String attemptId);

  TaskEither<AppException, List<ExamHistoryEntity>> getMyAttempts();
}
