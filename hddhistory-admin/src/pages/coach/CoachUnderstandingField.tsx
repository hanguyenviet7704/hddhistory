import React from "react";
import {
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
} from "@mui/material";

import { CoachUnderstanding } from "../../types/interface/coach.interface";

interface Props {
  value: CoachUnderstanding;
  onChange: (value: CoachUnderstanding) => void;
}

/**
 * Công tắc "Coach hiểu câu hỏi bằng gì". Cả hai cách đều chỉ trả lời từ dữ
 * kiện của đồ thị kèm nguồn; khác nhau ở bước đọc câu hỏi.
 */
const CoachUnderstandingField: React.FC<Props> = ({ value, onChange }) => (
  <FormControl>
    <FormLabel id="coach-understanding-label">Cách hiểu câu hỏi</FormLabel>
    <RadioGroup
      aria-labelledby="coach-understanding-label"
      value={value}
      onChange={(e) => onChange(e.target.value as CoachUnderstanding)}
    >
      <FormControlLabel
        value="rules"
        control={<Radio size="small" />}
        label="Luật cụm từ (mặc định)"
      />
      <FormControlLabel
        value="model"
        control={<Radio size="small" />}
        label="Mô hình đã huấn luyện (luật làm dự phòng)"
      />
    </RadioGroup>
    <p className="text-xs text-slate-500">
      Mô hình nhận ra thực thể (cả khi gõ không dấu, sai chính tả), loại câu
      hỏi và quan hệ được hỏi; khi mô hình không chắc, Coach dùng lại luật. Câu
      trả lời vẫn chỉ lấy từ đồ thị, có dẫn nguồn.
    </p>
  </FormControl>
);

export default CoachUnderstandingField;
