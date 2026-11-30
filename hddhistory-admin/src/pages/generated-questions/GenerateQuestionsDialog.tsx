import React, { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";

import { generatedQuestionService } from "../../services/generatedQuestionService";
import { useNotification } from "../../utils/hooks/useNotification";
import KeypointPicker, { KeypointOption } from "./KeypointPicker";

interface Props {
  open: boolean;
  periods: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}

const MAX = 20;

/**
 * Sinh câu nháp. Thu hẹp nguồn bằng thời kỳ, một thực thể, hoặc một keypoint
 * (đường đi chạm các thực thể của keypoint; câu gắn sẵn vào keypoint đó).
 */
const GenerateQuestionsDialog: React.FC<Props> = ({ open, periods, onClose, onDone }) => {
  const { showSuccess, showError } = useNotification();
  const [periodId, setPeriodId] = useState("p11_phapthuoc");
  const [entityId, setEntityId] = useState("");
  const [keypoint, setKeypoint] = useState<KeypointOption | null>(null);
  const [count, setCount] = useState(5);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      const res = await generatedQuestionService.generate({
        periodId: periodId || undefined,
        entityId: entityId.trim() || undefined,
        keypointId: keypoint?._id,
        count,
      });
      const r = res?.data ?? res ?? {};
      if (!r.pathsFound) {
        showError("Không có đường đi nào khớp bộ lọc");
      } else {
        showSuccess(
          `Đã sinh ${r.created}/${r.requested} câu nháp` +
            (r.failedCalls ? ` (${r.failedCalls} lượt gọi lỗi)` : ""),
        );
      }
      onDone();
    } catch (err: any) {
      showError(err?.response?.data?.message ?? "Sinh câu hỏi thất bại");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog open={open} onClose={running ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Sinh câu hỏi từ đồ thị tri thức</DialogTitle>
      <DialogContent className="space-y-4 !pt-2">
        <p className="text-sm text-gray-500">
          Mỗi câu lấy từ một đường đi 1–2 bước trên đồ thị. Mô hình chỉ được dùng các dữ
          kiện của đường đi; câu vào hàng chờ duyệt, chưa tới người học.
        </p>
        <TextField
          select
          fullWidth
          size="small"
          label="Thời kỳ"
          value={periodId}
          onChange={(e) => setPeriodId(e.target.value)}
        >
          <MenuItem value="">Mọi thời kỳ</MenuItem>
          {periods.map((p) => (
            <MenuItem key={p.id} value={p.id}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          fullWidth
          size="small"
          label="Mã thực thể (tuỳ chọn)"
          placeholder="vd hoa_uoc_giap_tuat"
          value={entityId}
          onChange={(e) => setEntityId(e.target.value)}
        />
        <KeypointPicker
          value={keypoint}
          onChange={setKeypoint}
          label="Keypoint (tuỳ chọn)"
          helperText="Chọn keypoint thì câu sinh từ các thực thể của keypoint và gắn sẵn vào nó."
        />
        <TextField
          fullWidth
          size="small"
          type="number"
          label="Số câu"
          value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(MAX, Number(e.target.value) || 1)))}
          inputProps={{ min: 1, max: MAX }}
          helperText={`Tối đa ${MAX}; mỗi câu một lượt gọi mô hình, vài giây mỗi câu.`}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={running}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={run} disabled={running}>
          {running ? "Đang sinh..." : "Sinh câu hỏi"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default GenerateQuestionsDialog;
