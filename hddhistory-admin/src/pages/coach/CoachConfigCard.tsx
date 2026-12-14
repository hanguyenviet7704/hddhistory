import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  CircularProgress,
  FormControlLabel,
  Paper,
  Switch,
  TextField,
} from "@mui/material";

import { coachService } from "../../services/coachService";
import { CoachConfigView } from "../../types/interface/coach.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { apiErrorMessage } from "./coachLabels";
import CoachUnderstandingField from "./CoachUnderstandingField";

const LIMIT_MIN = 1;
const LIMIT_MAX = 1000;

/** Ô số giữ dạng chuỗi để người dùng xoá trắng rồi gõ lại được. */
interface ConfigForm {
  enabled: boolean;
  dailyQuestionLimit: string;
  understanding?: CoachConfigView["understanding"];
}

const toForm = (config: CoachConfigView): ConfigForm => ({
  enabled: config.enabled,
  dailyQuestionLimit: String(config.dailyQuestionLimit),
  understanding: config.understanding,
});

const parseLimit = (raw: string): number | null => {
  const value = Number(raw.trim());
  const ok = raw.trim() !== "" && Number.isInteger(value);
  return ok && value >= LIMIT_MIN && value <= LIMIT_MAX ? value : null;
};

const CoachConfigCard: React.FC = () => {
  const { showSuccess, showError } = useNotification();

  const [saved, setSaved] = useState<CoachConfigView | null>(null);
  const [form, setForm] = useState<ConfigForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const config = await coachService.getConfig();
      setSaved(config);
      setForm(toForm(config));
    } catch (err: any) {
      setLoadError(apiErrorMessage(err, "Không tải được cấu hình Coach"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const limit = form ? parseLimit(form.dailyQuestionLimit) : null;

  const dirty = useMemo(() => {
    if (!saved || !form) return false;
    const initial = toForm(saved);
    return (
      initial.enabled !== form.enabled ||
      initial.dailyQuestionLimit.trim() !== form.dailyQuestionLimit.trim() ||
      initial.understanding !== form.understanding
    );
  }, [saved, form]);

  const save = async () => {
    if (!form || limit === null) return;
    const dirtyUnderstanding = form.understanding !== saved?.understanding;
    setSaving(true);
    try {
      const config = await coachService.updateConfig({
        enabled: form.enabled,
        // Không gửi `model`: Coach trả lời bằng luật trên đồ thị, không LLM.
        dailyQuestionLimit: limit,
        // Chỉ gửi khi đổi: server cũ chưa có trường này.
        ...(dirtyUnderstanding ? { understanding: form.understanding } : {}),
      });
      setSaved(config);
      setForm(toForm(config));
      showSuccess("Đã lưu cấu hình Coach lịch sử");
    } catch (err: any) {
      showError(apiErrorMessage(err, "Lưu cấu hình thất bại"));
    } finally {
      setSaving(false);
    }
  };

  const patch = (next: Partial<ConfigForm>) =>
    setForm((prev) => (prev ? { ...prev, ...next } : prev));

  return (
    <Paper className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-medium text-slate-900">Cấu hình</h2>
        <p className="mt-1 text-sm text-slate-500">
          Đổi ở đây có hiệu lực ngay cho lượt hỏi kế tiếp, không cần deploy.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center p-6">
          <CircularProgress size={28} />
        </div>
      ) : loadError || !form || !saved ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={load}>
              Thử lại
            </Button>
          }
        >
          {loadError ?? "Không tải được cấu hình Coach"}
        </Alert>
      ) : (
        <>
          <div>
            <FormControlLabel
              control={
                <Switch
                  checked={form.enabled}
                  onChange={(e) => patch({ enabled: e.target.checked })}
                />
              }
              label="Bật Coach lịch sử"
            />
            <p className="-mt-1 ml-12 text-xs text-slate-500">
              Tắt thì app ẩn nút Coach và mọi câu hỏi đều bị từ chối với lời
              nhắn &ldquo;Coach đang tạm nghỉ&rdquo;.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextField
              label="Số câu hỏi mỗi ngày (mỗi người)"
              type="number"
              size="small"
              fullWidth
              value={form.dailyQuestionLimit}
              onChange={(e) => patch({ dailyQuestionLimit: e.target.value })}
              slotProps={{
                htmlInput: { min: LIMIT_MIN, max: LIMIT_MAX, step: 1 },
              }}
              error={limit === null}
              helperText={
                limit === null
                  ? `Nhập số nguyên từ ${LIMIT_MIN} đến ${LIMIT_MAX}.`
                  : "Đếm từ 00:00 giờ Việt Nam. Hỏi quá số này thì app báo mai hỏi tiếp."
              }
            />
          </div>

          {form.understanding && (
            <CoachUnderstandingField
              value={form.understanding}
              onChange={(understanding) => patch({ understanding })}
            />
          )}

          <div className="flex gap-2">
            <Button
              variant="contained"
              onClick={save}
              disabled={!dirty || limit === null || saving}
              startIcon={
                saving ? <CircularProgress size={16} color="inherit" /> : null
              }
            >
              {saving ? "Đang lưu…" : "Lưu"}
            </Button>
            <Button
              variant="text"
              onClick={() => setForm(toForm(saved))}
              disabled={!dirty || saving}
            >
              Hoàn tác
            </Button>
          </div>
        </>
      )}
    </Paper>
  );
};

export default CoachConfigCard;
