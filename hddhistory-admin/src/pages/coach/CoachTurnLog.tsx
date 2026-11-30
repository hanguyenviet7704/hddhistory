import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  CircularProgress,
  LinearProgress,
  MenuItem,
  Pagination,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from "@mui/material";

import { coachService } from "../../services/coachService";
import {
  CoachAdminTurnPage,
  CoachAdminTurnQuery,
  CoachTurnStatus,
} from "../../types/interface/coach.interface";
import { apiErrorMessage, STATUS_ORDER, statusLabel } from "./coachLabels";
import CoachTurnRow from "./CoachTurnRow";

const LIMIT_OPTIONS = [20, 50, 100];

const CoachTurnLog: React.FC = () => {
  const [status, setStatus] = useState<CoachTurnStatus | "">("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(LIMIT_OPTIONS[0]);

  const [data, setData] = useState<CoachAdminTurnPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Gõ nhanh thì các request về không theo thứ tự — chỉ nhận cái mới nhất.
  const requestSeq = useRef(0);

  // Chờ người dùng ngừng gõ rồi mới hỏi server, và về trang 1 cùng lúc để
  // không phải chạy hai request cho một lần đổi.
  useEffect(() => {
    const next = search.trim();
    const timer = setTimeout(() => {
      setQuery(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const params: CoachAdminTurnQuery = { page, limit };
      if (status) params.status = status;
      if (query) params.q = query;
      const result = await coachService.listTurns(params);
      if (seq === requestSeq.current) setData(result);
    } catch (err: any) {
      if (seq === requestSeq.current) {
        setError(apiErrorMessage(err, "Không tải được nhật ký câu hỏi"));
      }
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [status, query, page, limit]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / Math.max(1, data.limit)))
    : 1;
  const filtered = Boolean(status || query);

  return (
    <Paper className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-medium text-slate-900">Nhật ký câu hỏi</h2>
        <p className="mt-1 text-sm text-slate-500">
          Mỗi câu người học đã hỏi, kèm dữ kiện server dùng để trả lời và kết
          quả. Lọc <b>Chưa có tư liệu</b> để thấy chỗ đồ thị tri thức còn
          thiếu cần bổ sung.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <TextField
          select
          label="Trạng thái"
          size="small"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as CoachTurnStatus | "");
            setPage(1);
          }}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="">Tất cả</MenuItem>
          {STATUS_ORDER.map((value) => (
            <MenuItem key={value} value={value}>
              {statusLabel(value)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Tìm trong câu hỏi"
          size="small"
          placeholder="vd: Bạch Đằng"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 260 }}
        />
        <Button variant="outlined" onClick={load} disabled={loading}>
          Tải lại
        </Button>
      </div>

      {error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={load}>
              Thử lại
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {loading && !data ? (
        <div className="flex justify-center p-10">
          <CircularProgress />
        </div>
      ) : !data ? null : data.items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
          {filtered
            ? "Không có câu hỏi nào khớp bộ lọc."
            : "Chưa có ai hỏi Coach câu nào."}
        </div>
      ) : (
        <>
          <div className="relative overflow-x-auto">
            {/* Giữ bảng cũ khi chuyển trang/lọc, chỉ thêm vạch tải phía trên —
                thay bằng vòng xoay sẽ làm cả khối nhảy chiều cao. */}
            {loading && (
              <LinearProgress className="absolute left-0 right-0 top-0" />
            )}
            <Table size="small" className={loading ? "opacity-60" : undefined}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>Thời gian</TableCell>
                  <TableCell>Câu hỏi</TableCell>
                  <TableCell>Trạng thái</TableCell>
                  <TableCell>Thực thể</TableCell>
                  <TableCell>Câu trả lời</TableCell>
                  <TableCell>Model</TableCell>
                  <TableCell align="right" className="whitespace-nowrap">
                    Độ trễ (ms)
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.map((turn) => (
                  <CoachTurnRow key={turn.id} turn={turn} />
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
            <span>
              {data.total.toLocaleString("vi-VN")} câu hỏi · trang {data.page}/
              {totalPages}
            </span>
            <div className="flex items-center gap-3">
              <TextField
                select
                size="small"
                label="Mỗi trang"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                sx={{ minWidth: 110 }}
              >
                {LIMIT_OPTIONS.map((value) => (
                  <MenuItem key={value} value={value}>
                    {value}
                  </MenuItem>
                ))}
              </TextField>
              <Pagination
                count={totalPages}
                page={Math.min(page, totalPages)}
                onChange={(_, value) => setPage(value)}
                color="primary"
                shape="rounded"
                disabled={loading}
              />
            </div>
          </div>
        </>
      )}
    </Paper>
  );
};

export default CoachTurnLog;
