/**
 * Prompt ràng buộc theo đường đi: LLM chỉ thấy các dữ kiện đánh số của đường
 * đi trên đồ thị và bị cấm dùng tên riêng/năm không có trong đó.
 *
 * Chép NGUYÊN VĂN prompt đã đo trên 60 đường đi (0/57 câu vi phạm ràng buộc so
 * với 36/51 khi chỉ đưa tên thực thể). Sửa chữ thì tăng
 * `GENERATED_QUESTION_PROMPT_VERSION`, vì con số kia chỉ đúng cho bản này.
 */
const JSON_SPEC =
  '{"question": "...", "options": ["A", "B", "C", "D"], ' +
  '"answer": "<một trong 4 options, chép nguyên văn>", ' +
  '"explanation": "...", "used_facts": [<số thứ tự dữ kiện đã dùng>]}';

export function buildConstrainedPrompt(facts: readonly string[]): string {
  const numbered = facts.map((f, i) => `[${i + 1}] ${f}`).join('\n');

  return (
    'Dưới đây là các dữ kiện lịch sử đã được xác minh, trích từ đồ thị tri thức:\n\n' +
    numbered +
    '\n\n' +
    'Hãy soạn MỘT câu hỏi trắc nghiệm 4 lựa chọn dựa CHỈ trên các dữ kiện trên. ' +
    'Câu hỏi, đáp án đúng và lời giải thích không được dùng bất kỳ tên riêng hay năm/ngày nào ' +
    'không xuất hiện trong dữ kiện. Các phương án nhiễu phải sai rõ ràng so với dữ kiện. ' +
    'Trong "used_facts" ghi số thứ tự các dữ kiện đã dùng.\n' +
    'Trả về đúng định dạng JSON, không thêm chữ nào khác:\n' +
    JSON_SPEC
  );
}
