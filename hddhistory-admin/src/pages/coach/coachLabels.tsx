import React from "react";

import { CoachTurnStatus } from "../../types/interface/coach.interface";

/** Thứ tự hiển thị trong bộ lọc — cũng là danh sách trạng thái admin biết. */
export const STATUS_ORDER: CoachTurnStatus[] = [
  "answered",
  "no_data",
  "out_of_scope",
  "fallback",
];

const STATUS_STYLES: Record<
  CoachTurnStatus,
  { label: string; className: string }
> = {
  answered: {
    label: "Đã trả lời",
    className: "bg-emerald-100 text-emerald-700",
  },
  // Hổ phách: đây là hàng đợi thật của trang — câu hỏi mà đồ thị chưa có tư
  // liệu để trả lời, tức là chỗ cần bổ sung dữ liệu.
  no_data: {
    label: "Chưa có tư liệu",
    className: "bg-amber-100 text-amber-800",
  },
  out_of_scope: {
    label: "Ngoài phạm vi",
    className: "bg-slate-100 text-slate-600",
  },
  fallback: {
    label: "Trả lời dự phòng",
    className: "bg-sky-100 text-sky-700",
  },
};

export const statusLabel = (status: string): string =>
  STATUS_STYLES[status as CoachTurnStatus]?.label ?? status;

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status as CoachTurnStatus] ?? {
    label: status,
    className: "bg-gray-100 text-gray-700",
  };

  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${style.className}`}
    >
      {style.label}
    </span>
  );
}

/** Cách server tìm ra thực thể của câu hỏi (§5d bước 3–4). */
const LINK_METHOD_LABELS: Record<string, string> = {
  match: "Khớp tên trong câu hỏi",
  llm: "Model nhận diện",
  carry: "Lấy từ lượt trước / ngữ cảnh",
  none: "Không nhận diện được",
};

export const linkMethodLabel = (method: string): string =>
  LINK_METHOD_LABELS[method] ?? method;

export const formatTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("vi-VN", { hour12: false });
};

/**
 * Thông điệp lỗi của API. `message` là chuỗi với lỗi nghiệp vụ nhưng là MẢNG
 * với lỗi validate DTO (class-validator) — nối lại thay vì hiện "[object]".
 */
export const apiErrorMessage = (err: any, fallback: string): string => {
  const message = err?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
};
