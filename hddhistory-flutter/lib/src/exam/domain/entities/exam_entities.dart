part of '../../exam.dart';

enum ExamQuestionType { mcq, trueFalse }

enum ExamMode {
  /// Timed like the real exam; the server hands back a `deadline`.
  exam,

  /// Untimed.
  practice;

  String get apiValue => name;

  static ExamMode fromApi(String? value) => value == 'practice' ? ExamMode.practice : ExamMode.exam;
}

/// A row of the paper list (no questions).
class ExamSummaryEntity {
  const ExamSummaryEntity({
    required this.id,
    required this.code,
    required this.title,
    required this.year,
    required this.durationMinutes,
    required this.questionCount,
  });

  final String id;
  final String code;
  final String title;
  final int year;
  final int durationMinutes;
  final int questionCount;
}

class ExamOptionEntity {
  const ExamOptionEntity({required this.key, required this.text});

  final String key;
  final String text;
}

class ExamQuestionEntity {
  const ExamQuestionEntity({
    required this.order,
    required this.number,
    required this.type,
    required this.stem,
    this.passage,
    this.passageSource,
    this.options = const [],
    this.statements = const [],
  });

  /// Position in the whole paper (1-based). Answers are keyed by this.
  final int order;

  /// Number shown to the student, restarting at 1 in each part.
  final int number;
  final ExamQuestionType type;
  final String stem;
  final String? passage;
  final String? passageSource;
  final List<ExamOptionEntity> options;
  final List<ExamOptionEntity> statements;
}

class ExamPaperEntity {
  const ExamPaperEntity({
    required this.id,
    required this.code,
    required this.title,
    required this.year,
    required this.durationMinutes,
    required this.questions,
  });

  final String id;
  final String code;
  final String title;
  final int year;
  final int durationMinutes;
  final List<ExamQuestionEntity> questions;

  int get mcqCount => questions.where((q) => q.type == ExamQuestionType.mcq).length;
}

/// One question's answer: [choice] for MCQ, [statements] (`a` -> true/false) for
/// true/false. A missing key means that statement was left blank.
class ExamAnswerEntity {
  const ExamAnswerEntity({required this.order, this.choice, this.statements = const {}});

  final int order;
  final String? choice;
  final Map<String, bool> statements;

  bool isAnswered(ExamQuestionEntity question) => switch (question.type) {
    ExamQuestionType.mcq => choice != null,
    ExamQuestionType.trueFalse => statements.isNotEmpty,
  };

  ExamAnswerEntity withChoice(String? value) => ExamAnswerEntity(order: order, choice: value, statements: statements);

  ExamAnswerEntity withStatement(String key, bool? value) {
    final next = Map<String, bool>.from(statements);
    if (value == null) {
      next.remove(key);
    } else {
      next[key] = value;
    }
    return ExamAnswerEntity(order: order, choice: choice, statements: next);
  }
}

class ExamAttemptEntity {
  const ExamAttemptEntity({
    required this.attemptId,
    required this.paperId,
    required this.mode,
    required this.status,
    this.startedAt,
    this.deadline,
    this.answers = const [],
  });

  final String attemptId;
  final String paperId;
  final ExamMode mode;
  final String status;
  final DateTime? startedAt;

  /// Server-computed end of a timed attempt; null for practice.
  final DateTime? deadline;
  final List<ExamAnswerEntity> answers;
}

class ExamResultStatementEntity {
  const ExamResultStatementEntity({
    required this.key,
    required this.text,
    required this.answer,
    required this.correct,
    this.chosen,
    this.explanation,
  });

  final String key;
  final String text;
  final bool answer;
  final bool? chosen;
  final bool correct;
  final String? explanation;
}

class ExamResultQuestionEntity {
  const ExamResultQuestionEntity({
    required this.order,
    required this.number,
    required this.type,
    required this.stem,
    required this.correct,
    required this.points,
    this.topic,
    this.passage,
    this.passageSource,
    this.options = const [],
    this.correctKey,
    this.chosenKey,
    this.statements = const [],
    this.explanation,
    this.correctCount,
  });

  final int order;
  final int number;
  final ExamQuestionType type;
  final String? topic;
  final String stem;
  final String? passage;
  final String? passageSource;
  final List<ExamOptionEntity> options;
  final String? correctKey;
  final String? chosenKey;
  final List<ExamResultStatementEntity> statements;
  final String? explanation;
  final bool correct;
  final double points;

  /// True/false only: how many of the four statements were right.
  final int? correctCount;

  bool get isAnswered => type == ExamQuestionType.mcq ? chosenKey != null : statements.any((s) => s.chosen != null);
}

class ExamResultEntity {
  const ExamResultEntity({
    required this.attemptId,
    required this.paperId,
    required this.title,
    required this.code,
    required this.score,
    required this.maxScore,
    required this.mcqScore,
    required this.trueFalseScore,
    required this.wrongOrders,
    required this.answerVerified,
    required this.explanationStatus,
    required this.questions,
    this.durationSec,
  });

  final String attemptId;
  final String paperId;
  final String title;
  final String code;
  final double score;
  final double maxScore;
  final double mcqScore;
  final double trueFalseScore;
  final int? durationSec;
  final List<int> wrongOrders;
  final bool answerVerified;
  final String explanationStatus;
  final List<ExamResultQuestionEntity> questions;

  /// The key or the explanations have not been approved by a teacher yet.
  bool get pendingReview => explanationStatus == 'ai_draft' || !answerVerified;

  int get correctCount => questions.where((q) => q.correct).length;
}

/// A submitted attempt in the history list.
class ExamHistoryEntity {
  const ExamHistoryEntity({
    required this.id,
    required this.paperId,
    required this.mode,
    required this.score,
    required this.maxScore,
    this.submittedAt,
    this.durationSec,
  });

  final String id;
  final String paperId;
  final ExamMode mode;
  final double score;
  final double maxScore;
  final DateTime? submittedAt;
  final int? durationSec;
}
