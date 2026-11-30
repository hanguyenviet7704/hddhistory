export enum GeneratedQuestionStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

/**
 * Phiên bản prompt ràng buộc theo đường đi. Đổi chữ trong prompt thì tăng số,
 * để câu sinh bằng prompt cũ vẫn truy được về đúng prompt đã đo.
 */
export const GENERATED_QUESTION_PROMPT_VERSION = 'kg-path-constrained-v1';

/** Trần số câu một lần bấm "Sinh câu hỏi" (mỗi câu = một lượt gọi LLM). */
export const GENERATED_QUESTION_MAX_PER_REQUEST = 20;

/** Mã vi phạm/cảnh báo của bộ kiểm tra luật. */
export enum QuestionViolation {
  JSON = 'json',
  OPTIONS = 'options',
  ANSWER_NOT_IN_OPTIONS = 'answer_not_in_options',
  YEAR_OUTSIDE_PATH = 'year_outside_path',
  ENTITY_OUTSIDE_PATH = 'entity_outside_path',
  ANSWER_UNVERIFIED = 'answer_unverified',
  META_OPTION = 'meta_option',
}
