import React from "react";

import CoachConfigCard from "./CoachConfigCard";
import CoachTurnLog from "./CoachTurnLog";

/**
 * Coach lịch sử: người học hỏi tự do, coach chỉ trả lời từ dữ kiện trong đồ
 * thị tri thức. Trang này có hai việc — bật/tắt và chỉnh coach, và đọc lại
 * các câu đã hỏi để biết đồ thị còn thiếu gì.
 */
const CoachPage: React.FC = () => (
  <div className="space-y-6 p-6">
    <div>
      <h1 className="text-xl font-semibold text-slate-900">Coach lịch sử</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-500">
        Người học hỏi tự do về lịch sử Việt Nam; Coach chỉ trả lời bằng dữ kiện
        có trong đồ thị tri thức, có dẫn nguồn. Câu trả lời được ghép bằng luật
        và mẫu câu từ chính các dữ kiện đó, không dùng mô hình ngôn ngữ (LLM).
      </p>
    </div>

    <CoachConfigCard />
    <CoachTurnLog />
  </div>
);

export default CoachPage;
