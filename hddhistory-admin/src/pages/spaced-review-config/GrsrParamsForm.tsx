import React from "react";
import { MenuItem, TextField } from "@mui/material";

import {
  GrsrParams,
  GrsrRelationClass,
  GrsrSessionRule,
} from "../../services/spacedReviewConfigService";

/** Mặc định đã tinh chỉnh (khớp grsr.params.ts của API). */
export const GRSR_DEFAULTS: GrsrParams = {
  alpha: 0.05,
  gamma: 0.3,
  hops: 1,
  rhoMax: 0.5,
  classWeights: {
    prerequisite: 1,
    causal: 1,
    part_whole: 0.8,
    temporal: 0.6,
    participation: 0.5,
    kinship: 0.3,
    place: 0.2,
    other: 0.3,
  },
  sharedEntityWeight: 0.25,
  beta: 0.02,
  budgetSeconds: 300,
  targetRetention: 0.9,
  secondsPerQuestion: null,
  horizonDays: 7,
  maxTargetsPerFailure: 5,
  minDelta: 0.05,
  sessionRule: "due_first",
};

type ScalarKey = Exclude<keyof GrsrParams, "classWeights" | "sessionRule">;

interface FieldSpec {
  key: ScalarKey;
  label: string;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
  optional?: boolean;
  help: string;
}

const FIELDS: FieldSpec[] = [
  { key: "alpha", label: "α — cường độ lan truyền", min: 0, max: 5, step: 0.05, help: "0 = tắt lan truyền (chỉ còn FSRS + phiên theo ngân sách)." },
  { key: "gamma", label: "γ — suy giảm theo bước", min: 0, max: 1, step: 0.05, help: "Ảnh hưởng ở bước d nhân γ^d." },
  { key: "hops", label: "k — số bước tối đa", min: 1, max: 2, step: 1, integer: true, help: "1 hoặc 2 bước trên đồ thị." },
  { key: "rhoMax", label: "ρ_max — trần giảm độ bền", min: 0, max: 0.9, step: 0.05, help: "Một lần nộp trừ tối đa phần này của độ bền." },
  { key: "sharedEntityWeight", label: "Trọng số chung thực thể", min: 0, max: 1, step: 0.05, help: "Hai keypoint nhắc cùng một thực thể." },
  { key: "beta", label: "β — phạt tải nhận thức", min: 0, max: 1, step: 0.01, help: "Trừ cho mỗi thời kỳ lịch sử thêm vào phiên." },
  { key: "budgetSeconds", label: "T_max — ngân sách phiên (giây)", min: 180, max: 420, step: 30, integer: true, help: "3–7 phút." },
  { key: "targetRetention", label: "R_target — xác suất nhớ mục tiêu", min: 0.7, max: 0.97, step: 0.01, help: "Hẹn ôn khi xác suất nhớ xuống mức này." },
  { key: "secondsPerQuestion", label: "Giây mỗi câu", min: 5, max: 120, step: 1, optional: true, help: "Để trống = tự lấy trung vị thời gian trả lời đã ghi (thiếu dữ liệu → 18 giây)." },
  { key: "horizonDays", label: "Δt — tầm nhìn (ngày)", min: 1, max: 30, step: 1, integer: true, help: "Lợi ích một lần ôn tính tới t + Δt." },
  { key: "maxTargetsPerFailure", label: "κ_max — số keypoint tối đa mỗi lần sai", min: 0, max: 200, step: 1, integer: true, help: "Chỉ đẩy các keypoint liên kết mạnh nhất; 0 = không giới hạn." },
  { key: "minDelta", label: "ε — phần trừ tối thiểu", min: 0, max: 0.5, step: 0.01, help: "Bỏ thay đổi độ bền nhỏ hơn mức này." },
];

const SESSION_RULES: Record<GrsrSessionRule, string> = {
  gain: "Tối ưu lợi ích trong ngân sách",
  due_first: "Theo thứ tự đến hạn trong ngân sách",
};

const CLASS_LABELS: Record<GrsrRelationClass, string> = {
  prerequisite: "Tiền đề",
  causal: "Nhân quả",
  part_whole: "Thành phần",
  temporal: "Thời gian",
  participation: "Tham gia",
  kinship: "Thân tộc",
  place: "Địa danh",
  other: "Khác (loại chưa xếp lớp)",
};

const rangeError = (
  value: number | null,
  min: number,
  max: number,
  integer?: boolean,
  optional?: boolean,
): string | null => {
  if (value == null) return optional ? null : "Bắt buộc";
  if (!Number.isFinite(value)) return "Không phải số";
  if (integer && !Number.isInteger(value)) return "Phải là số nguyên";
  if (value < min || value > max) return `Trong khoảng ${min}–${max}`;
  return null;
};

/** Lỗi theo trường; rỗng = hợp lệ. Khoá lớp quan hệ có tiền tố `w.`. */
export const validateGrsr = (p: GrsrParams): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const f of FIELDS) {
    const e = rangeError(p[f.key], f.min, f.max, f.integer, f.optional);
    if (e) errors[f.key] = e;
  }
  for (const cls of Object.keys(CLASS_LABELS) as GrsrRelationClass[]) {
    const e = rangeError(p.classWeights[cls], 0, 2);
    if (e) errors[`w.${cls}`] = e;
  }
  return errors;
};

const parse = (raw: string): number | null =>
  raw.trim() === "" ? null : Number(raw);

interface Props {
  value: GrsrParams;
  errors: Record<string, string>;
  onChange: (next: GrsrParams) => void;
}

const GrsrParamsForm: React.FC<Props> = ({ value, errors, onChange }) => (
  <div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <TextField
          key={f.key}
          label={f.label}
          type="number"
          size="small"
          value={value[f.key] ?? ""}
          onChange={(e) => onChange({ ...value, [f.key]: parse(e.target.value) })}
          inputProps={{ min: f.min, max: f.max, step: f.step }}
          error={Boolean(errors[f.key])}
          helperText={errors[f.key] ?? f.help}
        />
      ))}
      <TextField
        select
        label="Cách chọn phiên"
        size="small"
        value={value.sessionRule}
        onChange={(e) =>
          onChange({ ...value, sessionRule: e.target.value as GrsrSessionRule })
        }
        helperText="Cả hai đều giới hạn theo T_max."
      >
        {(Object.keys(SESSION_RULES) as GrsrSessionRule[]).map((r) => (
          <MenuItem key={r} value={r}>
            {SESSION_RULES[r]}
          </MenuItem>
        ))}
      </TextField>
    </div>

    <p className="mb-1 mt-6 text-sm font-medium">W — trọng số theo lớp quan hệ</p>
    <p className="mb-3 text-xs text-gray-500">
      Quên một keypoint kéo các keypoint nối với nó qua quan hệ lớp này về sớm
      hơn, mạnh theo trọng số (0–2). Đặt 0 để bỏ hẳn một lớp.
    </p>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {(Object.keys(CLASS_LABELS) as GrsrRelationClass[]).map((cls) => (
        <TextField
          key={cls}
          label={CLASS_LABELS[cls]}
          type="number"
          size="small"
          value={value.classWeights[cls] ?? ""}
          onChange={(e) =>
            onChange({
              ...value,
              classWeights: {
                ...value.classWeights,
                [cls]: parse(e.target.value) as number,
              },
            })
          }
          inputProps={{ min: 0, max: 2, step: 0.1 }}
          error={Boolean(errors[`w.${cls}`])}
          helperText={errors[`w.${cls}`]}
        />
      ))}
    </div>
  </div>
);

export default GrsrParamsForm;
