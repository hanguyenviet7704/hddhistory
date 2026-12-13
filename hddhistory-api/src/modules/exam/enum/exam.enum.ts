export enum ExamQuestionType {
  MCQ = 'mcq',
  TRUE_FALSE = 'true_false',
}

export enum ExamStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
}

export enum ExamAttemptMode {
  /** Timed, like the real exam: the client counts down from `durationMinutes`. */
  EXAM = 'exam',
  /** Untimed practice. */
  PRACTICE = 'practice',
}

export enum ExamAttemptStatus {
  IN_PROGRESS = 'in_progress',
  SUBMITTED = 'submitted',
}

export enum ExplanationStatus {
  /** Drafted by AI, not yet reviewed by a teacher. */
  AI_DRAFT = 'ai_draft',
  REVIEWED = 'reviewed',
}
