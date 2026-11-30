/** Kết quả của một lượt hỏi, đúng chữ của hợp đồng HTTP (Flutter + admin). */
export enum CoachTurnStatus {
  ANSWERED = 'answered',
  NO_DATA = 'no_data',
  OUT_OF_SCOPE = 'out_of_scope',
  /** Chỉ còn ở lượt cũ: Gemini hỏng, đọc nguyên văn dữ kiện. */
  FALLBACK = 'fallback',
}

/** Cách lượt hỏi tìm ra thực thể gốc (seed) — admin đọc để xem đường nào hụt. */
export enum CoachLinkMethod {
  /** Tên/bí danh trong câu hỏi khớp thẳng với đồ thị. */
  MATCH = 'match',
  /** Chỉ còn ở lượt cũ (trước khi bỏ Gemini): LLM chọn thực thể. */
  LLM = 'llm',
  /** Câu nối tiếp, mượn thực thể của lượt trước / của ngữ cảnh. */
  CARRY = 'carry',
  NONE = 'none',
}

/** Cuộc trò chuyện mở từ đâu trong app. */
export enum CoachContextKind {
  FREE = 'free',
  ENTITY = 'entity',
  KEYPOINT = 'keypoint',
}

/**
 * Tên "model" ghi vào mỗi lượt và trả cho admin (`defaultModel`): coach trả lời
 * bằng luật + mẫu câu trên đồ thị, không gọi LLM nào.
 */
export const COACH_ENGINE = 'kg-rules';
