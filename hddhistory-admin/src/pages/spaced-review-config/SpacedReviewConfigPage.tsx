import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  CircularProgress,
  FormControlLabel,
  Paper,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";

import {
  SpacedReviewConfig,
  spacedReviewConfigService,
} from "../../services/spacedReviewConfigService";
import { useNotification } from "../../utils/hooks/useNotification";

const DEFAULTS: SpacedReviewConfig = {
  scheduler: "fsrs",
  optimizeEnabled: false,
  minReviewsForOptimize: 400,
  testClock: { enabled: false, daySeconds: 60 },
};

const SCHEDULER_HELP: Record<SpacedReviewConfig["scheduler"], string> = {
  leitner: "Bậc cố định 1 → 3 → 7 → 14 → 30 ngày; sai là về bậc đầu.",
  fsrs: "FSRS-6 (mặc định): hẹn ôn khi xác suất còn nhớ xuống 90%, khoảng cách tính riêng theo từng câu đã làm. Phiên hôm nay lấy tối đa 10 câu đến hạn sớm nhất.",
};

const SpacedReviewConfigPage: React.FC = () => {
  const { showSuccess, showError } = useNotification();

  const [form, setForm] = useState<SpacedReviewConfig>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testClockAllowed, setTestClockAllowed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await spacedReviewConfigService.get();
      const d = res?.data ?? {};
      setForm({
        scheduler: d.scheduler === "leitner" ? "leitner" : "fsrs",
        optimizeEnabled: d.optimizeEnabled ?? DEFAULTS.optimizeEnabled,
        minReviewsForOptimize:
          d.minReviewsForOptimize ?? DEFAULTS.minReviewsForOptimize,
        testClock: {
          enabled: Boolean(d.testClock?.enabled),
          daySeconds: d.testClock?.daySeconds ?? DEFAULTS.testClock.daySeconds,
        },
      });
      setTestClockAllowed(Boolean(d.testClockAllowed));
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Không tải được cấu hình");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const daySeconds = form.testClock.daySeconds;
  const daySecondsInvalid =
    !Number.isInteger(daySeconds) || daySeconds < 10 || daySeconds > 86400;
  const invalid = form.testClock.enabled && daySecondsInvalid;

  const save = async () => {
    if (invalid) {
      showError("Tham số chưa hợp lệ");
      return;
    }
    setSaving(true);
    try {
      await spacedReviewConfigService.update(form);
      showSuccess("Đã lưu cấu hình");
    } catch (err: any) {
      showError(err?.response?.data?.message ?? "Lưu thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6">
      <header className="mb-5">
        <h1 className="text-xl font-semibold">Lịch ôn</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          Mỗi câu trắc nghiệm người học đã làm có lịch ôn riêng; phiên hôm nay
          lấy tối đa 10 câu đến hạn sớm nhất.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-16">
          <CircularProgress size={26} />
        </div>
      ) : (
        <Paper variant="outlined" className="max-w-3xl p-5">
          {error && (
            <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <p className="mb-2 text-sm font-medium">Lịch ôn</p>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={form.scheduler}
            onChange={(_, scheduler) =>
              scheduler && setForm((p) => ({ ...p, scheduler }))
            }
            aria-label="Chọn lịch ôn"
          >
            <ToggleButton value="fsrs">FSRS-6</ToggleButton>
            <ToggleButton value="leitner">Leitner</ToggleButton>
          </ToggleButtonGroup>
          <p className="mb-6 mt-2 text-xs text-gray-500">
            {SCHEDULER_HELP[form.scheduler]}
          </p>

          <FormControlLabel
            control={
              <Switch
                checked={form.optimizeEnabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, optimizeEnabled: e.target.checked }))
                }
              />
            }
            label="Tối ưu FSRS theo từng người"
          />
          <p className="mb-5 mt-1 text-xs text-gray-500">
            Chạy mỗi đêm lúc 3 giờ. Có tác dụng khi lịch ôn là FSRS-6.
          </p>

          <TextField
            label="Số lần ôn tối thiểu"
            type="number"
            size="small"
            fullWidth
            value={form.minReviewsForOptimize}
            disabled={!form.optimizeEnabled}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                minReviewsForOptimize: Number(e.target.value),
              }))
            }
            inputProps={{ min: 50, max: 100000 }}
            helperText="Người học có ít lần ôn hơn vẫn dùng bộ trọng số mặc định."
          />

          <section className="mt-6 border-t pt-4">
            <FormControlLabel
              control={
                <Switch
                  checked={form.testClock.enabled}
                  disabled={!testClockAllowed}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      testClock: { ...p.testClock, enabled: e.target.checked },
                    }))
                  }
                />
              }
              label="Đồng hồ test (1 ngày = 1 phút)"
            />
            {testClockAllowed ? (
              <p className="mb-3 mt-1 rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Chỉ để test. Khi bật, mọi khoảng "ngày" của lịch ôn (Leitner,
                FSRS-6) co lại còn số giây bên dưới cho mọi người học trên
                server này. Tắt sau khi test xong.
              </p>
            ) : (
              <p className="mb-3 mt-1 text-xs text-gray-500">
                Server không cho phép đồng hồ test.
              </p>
            )}
            <TextField
              label="Số giây của một ngày"
              type="number"
              size="small"
              fullWidth
              value={form.testClock.daySeconds}
              disabled={!testClockAllowed || !form.testClock.enabled}
              error={form.testClock.enabled && daySecondsInvalid}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  testClock: {
                    ...p.testClock,
                    daySeconds: Number(e.target.value),
                  },
                }))
              }
              inputProps={{ min: 10, max: 86400 }}
              helperText="10–86400. 60 = mỗi ngày lịch ôn dài 1 phút."
            />
          </section>

          <div className="mt-6 flex items-center gap-3">
            <Button
              variant="contained"
              onClick={save}
              disabled={saving || invalid}
            >
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
            <Button onClick={load} disabled={saving}>
              Khôi phục
            </Button>
          </div>

          <p className="mt-5 border-t pt-4 text-xs leading-relaxed text-gray-500">
            Đổi lịch chỉ ảnh hưởng các lần ôn <strong>sau</strong> khi lưu; hạn
            ôn đã hẹn giữ nguyên. Máy chủ đọc lại cấu hình tối đa sau 10 giây.
          </p>
        </Paper>
      )}
    </div>
  );
};

export default SpacedReviewConfigPage;
