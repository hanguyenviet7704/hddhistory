import { GeneratedQuestionStatus } from "../../services/generatedQuestionService";

export const STATUS_LABEL: Record<GeneratedQuestionStatus, string> = {
  draft: "Nháp",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};

const VIOLATIONS: Record<string, string> = {
  json: "mô hình trả về sai định dạng",
  options: "cần đúng 4 phương án khác nhau",
  answer_not_in_options: "đáp án không nằm trong các phương án",
  year_outside_path: "năm không có trong dữ kiện",
  entity_outside_path: "nhắc thực thể ngoài đường đi",
  meta_option: "có phương án kiểu \"cả ba đều đúng\" / \"không có đáp án đúng\" — nên thay",
  answer_unverified: "đáp án chưa nối được bằng một cạnh của đồ thị — kiểm tra kỹ",
};

/** "year_outside_path:1288,1862" → "năm không có trong dữ kiện (1288,1862)". */
export const VIOLATION_LABEL = (code: string) => {
  const [key, detail] = code.split(":");
  const text = VIOLATIONS[key] ?? key;
  return detail ? `${text} (${detail})` : text;
};
