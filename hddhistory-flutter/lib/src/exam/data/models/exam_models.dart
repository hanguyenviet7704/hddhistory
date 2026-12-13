part of '../../exam.dart';

ExamQuestionType _questionTypeFromApi(String? value) => value == 'true_false' ? ExamQuestionType.trueFalse : ExamQuestionType.mcq;

@freezed
abstract class ExamSummaryModel with _$ExamSummaryModel {
  const factory ExamSummaryModel({
    @Default('') String id,
    @Default('') String code,
    @Default('') String title,
    @Default(0) int year,
    @Default(50) int durationMinutes,
    @Default(0) int questionCount,
  }) = _ExamSummaryModel;

  factory ExamSummaryModel.fromJson(Map<String, dynamic> json) => _$ExamSummaryModelFromJson(json);
}

@freezed
abstract class ExamOptionModel with _$ExamOptionModel {
  const factory ExamOptionModel({
    @Default('') String key,
    @Default('') String text,
  }) = _ExamOptionModel;

  factory ExamOptionModel.fromJson(Map<String, dynamic> json) => _$ExamOptionModelFromJson(json);
}

@freezed
abstract class ExamQuestionModel with _$ExamQuestionModel {
  const factory ExamQuestionModel({
    @Default(0) int order,
    @Default(0) int number,
    @Default('mcq') String type,
    @Default('') String stem,
    String? passage,
    String? passageSource,
    @Default([]) List<ExamOptionModel> options,
    @Default([]) List<ExamOptionModel> statements,
  }) = _ExamQuestionModel;

  factory ExamQuestionModel.fromJson(Map<String, dynamic> json) => _$ExamQuestionModelFromJson(json);
}

@freezed
abstract class ExamPaperModel with _$ExamPaperModel {
  const factory ExamPaperModel({
    @Default('') String id,
    @Default('') String code,
    @Default('') String title,
    @Default(0) int year,
    @Default(50) int durationMinutes,
    @Default([]) List<ExamQuestionModel> questions,
  }) = _ExamPaperModel;

  factory ExamPaperModel.fromJson(Map<String, dynamic> json) => _$ExamPaperModelFromJson(json);
}

@freezed
abstract class ExamAnswerModel with _$ExamAnswerModel {
  const factory ExamAnswerModel({
    @Default(0) int order,
    String? choice,
    Map<String, bool>? statements,
  }) = _ExamAnswerModel;

  factory ExamAnswerModel.fromJson(Map<String, dynamic> json) => _$ExamAnswerModelFromJson(json);
}

@freezed
abstract class ExamAttemptModel with _$ExamAttemptModel {
  const factory ExamAttemptModel({
    @Default('') String attemptId,
    @Default('') String paperId,
    @Default('exam') String mode,
    @Default('in_progress') String status,
    DateTime? startedAt,
    DateTime? deadline,
    @Default([]) List<ExamAnswerModel> answers,
  }) = _ExamAttemptModel;

  factory ExamAttemptModel.fromJson(Map<String, dynamic> json) => _$ExamAttemptModelFromJson(json);
}

@freezed
abstract class ExamResultStatementModel with _$ExamResultStatementModel {
  const factory ExamResultStatementModel({
    @Default('') String key,
    @Default('') String text,
    @Default(false) bool answer,
    bool? chosen,
    @Default(false) bool correct,
    String? explanation,
  }) = _ExamResultStatementModel;

  factory ExamResultStatementModel.fromJson(Map<String, dynamic> json) => _$ExamResultStatementModelFromJson(json);
}

@freezed
abstract class ExamResultQuestionModel with _$ExamResultQuestionModel {
  const factory ExamResultQuestionModel({
    @Default(0) int order,
    @Default(0) int number,
    @Default('mcq') String type,
    String? topic,
    @Default('') String stem,
    String? passage,
    String? passageSource,
    @Default([]) List<ExamOptionModel> options,
    String? correctKey,
    String? chosenKey,
    @Default([]) List<ExamResultStatementModel> statements,
    String? explanation,
    @Default(false) bool correct,
    @Default(0) double points,
    int? correctCount,
  }) = _ExamResultQuestionModel;

  factory ExamResultQuestionModel.fromJson(Map<String, dynamic> json) => _$ExamResultQuestionModelFromJson(json);
}

@freezed
abstract class ExamResultModel with _$ExamResultModel {
  const factory ExamResultModel({
    @Default('') String attemptId,
    @Default('') String paperId,
    @Default('') String title,
    @Default('') String code,
    @Default(0) double score,
    @Default(10) double maxScore,
    @Default(0) double mcqScore,
    @Default(0) double trueFalseScore,
    int? durationSec,
    @Default([]) List<int> wrongOrders,
    @Default(false) bool answerVerified,
    @Default('') String explanationStatus,
    @Default([]) List<ExamResultQuestionModel> questions,
  }) = _ExamResultModel;

  factory ExamResultModel.fromJson(Map<String, dynamic> json) => _$ExamResultModelFromJson(json);
}

@freezed
abstract class ExamHistoryModel with _$ExamHistoryModel {
  const factory ExamHistoryModel({
    @Default('') String id,
    @Default('') String paperId,
    @Default('exam') String mode,
    @Default(0) double score,
    @Default(10) double maxScore,
    DateTime? submittedAt,
    int? durationSec,
  }) = _ExamHistoryModel;

  factory ExamHistoryModel.fromJson(Map<String, dynamic> json) => _$ExamHistoryModelFromJson(json);
}

extension ExamSummaryModelX on ExamSummaryModel {
  ExamSummaryEntity toEntity() => ExamSummaryEntity(
    id: id,
    code: code,
    title: title,
    year: year,
    durationMinutes: durationMinutes,
    questionCount: questionCount,
  );
}

extension ExamOptionModelX on ExamOptionModel {
  ExamOptionEntity toEntity() => ExamOptionEntity(key: key, text: text);
}

extension ExamQuestionModelX on ExamQuestionModel {
  ExamQuestionEntity toEntity() => ExamQuestionEntity(
    order: this.order,
    number: number,
    type: _questionTypeFromApi(type),
    stem: stem,
    passage: passage,
    passageSource: passageSource,
    options: options.map((o) => o.toEntity()).toList(),
    statements: statements.map((s) => s.toEntity()).toList(),
  );
}

extension ExamPaperModelX on ExamPaperModel {
  ExamPaperEntity toEntity() => ExamPaperEntity(
    id: id,
    code: code,
    title: title,
    year: year,
    durationMinutes: durationMinutes,
    questions: (List.of(questions)..sort((a, b) => a.order.compareTo(b.order))).map((q) => q.toEntity()).toList(),
  );
}

extension ExamAnswerModelX on ExamAnswerModel {
  ExamAnswerEntity toEntity() => ExamAnswerEntity(order: this.order, choice: choice, statements: statements ?? const {});
}

extension ExamAttemptModelX on ExamAttemptModel {
  ExamAttemptEntity toEntity() => ExamAttemptEntity(
    attemptId: attemptId,
    paperId: paperId,
    mode: ExamMode.fromApi(mode),
    status: status,
    startedAt: startedAt?.toLocal(),
    deadline: deadline?.toLocal(),
    answers: answers.map((a) => a.toEntity()).toList(),
  );
}

extension ExamResultStatementModelX on ExamResultStatementModel {
  ExamResultStatementEntity toEntity() => ExamResultStatementEntity(
    key: key,
    text: text,
    answer: answer,
    chosen: chosen,
    correct: correct,
    explanation: explanation,
  );
}

extension ExamResultQuestionModelX on ExamResultQuestionModel {
  ExamResultQuestionEntity toEntity() => ExamResultQuestionEntity(
    order: this.order,
    number: number,
    type: _questionTypeFromApi(type),
    topic: topic,
    stem: stem,
    passage: passage,
    passageSource: passageSource,
    options: options.map((o) => o.toEntity()).toList(),
    correctKey: correctKey,
    chosenKey: chosenKey,
    statements: statements.map((s) => s.toEntity()).toList(),
    explanation: explanation,
    correct: correct,
    points: points,
    correctCount: correctCount,
  );
}

extension ExamResultModelX on ExamResultModel {
  ExamResultEntity toEntity() => ExamResultEntity(
    attemptId: attemptId,
    paperId: paperId,
    title: title,
    code: code,
    score: score,
    maxScore: maxScore,
    mcqScore: mcqScore,
    trueFalseScore: trueFalseScore,
    durationSec: durationSec,
    wrongOrders: wrongOrders,
    answerVerified: answerVerified,
    explanationStatus: explanationStatus,
    questions: (List.of(questions)..sort((a, b) => a.order.compareTo(b.order))).map((q) => q.toEntity()).toList(),
  );
}

extension ExamHistoryModelX on ExamHistoryModel {
  ExamHistoryEntity toEntity() => ExamHistoryEntity(
    id: id,
    paperId: paperId,
    mode: ExamMode.fromApi(mode),
    score: score,
    maxScore: maxScore,
    submittedAt: submittedAt?.toLocal(),
    durationSec: durationSec,
  );
}
