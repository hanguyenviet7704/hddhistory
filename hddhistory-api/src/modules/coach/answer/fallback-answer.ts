/**
 * Câu cố định của coach (design §5d bước 8). Giữ ĐÚNG chữ của spec — app và
 * admin không dịch lại, chỉ hiển thị.
 */
export const COACH_OUT_OF_SCOPE_ANSWER =
  'Mình chỉ trò chuyện được về lịch sử Việt Nam thôi. Bạn muốn tìm hiểu nhân vật, sự kiện hay triều đại nào?';

export const COACH_NO_SEED_ANSWER =
  'Tư liệu của app chưa có thông tin về điều bạn hỏi. Bạn thử hỏi về một nhân vật, sự kiện hay triều đại cụ thể nhé.';

/** "A", "A và B", "A, B và C". */
export function joinVietnameseList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`;
}

/**
 * `insufficient` → no_data: "Tư liệu của app chưa có đủ thông tin để trả lời
 * câu này. Bạn thử hỏi về {tên các followUps} nhé." Không có tên nào để gợi ý
 * thì dùng câu no_data chung.
 */
export function insufficientAnswer(followUpNames: readonly string[]): string {
  if (!followUpNames.length) return COACH_NO_SEED_ANSWER;
  return `Tư liệu của app chưa có đủ thông tin để trả lời câu này. Bạn thử hỏi về ${joinVietnameseList(
    followUpNames,
  )} nhé.`;
}
