import React, { useCallback, useEffect, useState } from "react";
import {
  Button, Chip, CircularProgress, MenuItem, Paper, Tab, Table, TableBody, TableCell,
  TableHead, TablePagination, TableRow, Tabs, TextField,
} from "@mui/material";

import {
  GeneratedQuestion,
  GeneratedQuestionStatus,
  generatedQuestionService,
} from "../../services/generatedQuestionService";
import GenerateQuestionsDialog from "./GenerateQuestionsDialog";
import GeneratedQuestionDrawer from "./GeneratedQuestionDrawer";
import { STATUS_LABEL } from "./labels";

const STATUSES: (GeneratedQuestionStatus | "")[] = ["draft", "approved", "rejected", ""];

/**
 * Hàng chờ duyệt câu hỏi sinh từ đồ thị tri thức. Câu nháp không tới người học;
 * duyệt = đăng thành câu hỏi ôn (một lựa chọn) của keypoint.
 */
const GeneratedQuestionsPage: React.FC = () => {
  const [status, setStatus] = useState<GeneratedQuestionStatus | "">("draft");
  const [periodId, setPeriodId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [take, setTake] = useState(20);
  const [rows, setRows] = useState<GeneratedQuestion[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [periods, setPeriods] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<GeneratedQuestion | null>(null);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await generatedQuestionService.list({ status, periodId, search, page: page + 1, take });
      const d = res?.data ?? {};
      setRows(d.items ?? []);
      setTotalPages(d.totalPages ?? 0);
      setTotal(d.total ?? 0);
      setCounts(d.counts ?? {});
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Không tải được danh sách");
    } finally {
      setLoading(false);
    }
  }, [status, periodId, search, page, take]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    generatedQuestionService.periods().then(setPeriods).catch(() => setPeriods([]));
  }, []);

  const periodName = (id: string | null) => periods.find((p) => p.id === id)?.name ?? id ?? "—";

  return (
    <div className="p-6">
      <header className="mb-4 flex items-start gap-4">
        <div>
          <h1 className="text-xl font-semibold">Câu hỏi sinh tự động</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Câu trắc nghiệm sinh từ đường đi trên đồ thị tri thức; mô hình chỉ được dùng dữ kiện
            của đường đi. Duyệt xong, câu thành câu hỏi ôn của keypoint.
          </p>
        </div>
        <Button variant="contained" className="!ml-auto shrink-0" onClick={() => setGenerating(true)}>
          Sinh câu hỏi
        </Button>
      </header>

      <Tabs value={status} onChange={(_, v) => { setStatus(v); setPage(0); }} className="mb-3">
        {STATUSES.map((s) => (
          <Tab key={s || "all"} value={s}
            label={`${s ? STATUS_LABEL[s] : "Tất cả"}${s && counts[s] ? ` (${counts[s]})` : ""}`} />
        ))}
      </Tabs>

      <div className="mb-3 flex flex-wrap gap-3">
        <TextField select size="small" label="Thời kỳ" value={periodId} className="w-64"
          onChange={(e) => { setPeriodId(e.target.value); setPage(0); }}>
          <MenuItem value="">Mọi thời kỳ</MenuItem>
          {periods.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
        </TextField>
        <TextField size="small" label="Tìm trong câu hỏi" value={search} className="w-72"
          onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
      </div>

      {error && <p className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Paper variant="outlined">
        {loading ? (
          <div className="flex justify-center py-16"><CircularProgress size={26} /></div>
        ) : !rows.length ? (
          <p className="py-16 text-center text-sm text-gray-500">
            Chưa có câu nào ở mục này. Bấm "Sinh câu hỏi" để tạo câu nháp.
          </p>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Câu hỏi</TableCell>
                <TableCell>Đường đi</TableCell>
                <TableCell>Keypoint</TableCell>
                <TableCell>Kiểm tra</TableCell>
                <TableCell>Trạng thái</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r._id} hover className="cursor-pointer" onClick={() => setOpen(r)}>
                  <TableCell className="max-w-md">{r.question || <em>(trống)</em>}</TableCell>
                  <TableCell className="text-xs text-gray-600">
                    {r.kgPath.length} bước · {periodName(r.periodId)}
                  </TableCell>
                  <TableCell className="text-xs">{r.keypoint?.title?.vi ?? r.keypointId ?? "—"}</TableCell>
                  <TableCell>
                    <Chip size="small" color={r.validation?.passed ? "success" : "error"}
                      label={r.validation?.passed ? (r.validation.warnings?.length ? "Đạt, cần xem" : "Đạt") : "Vi phạm"} />
                  </TableCell>
                  <TableCell>{STATUS_LABEL[r.status]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <TablePagination component="div" count={total} page={page} rowsPerPage={take}
          rowsPerPageOptions={[10, 20, 50]} onPageChange={(_, p) => setPage(p)}
          onRowsPerPageChange={(e) => { setTake(Number(e.target.value)); setPage(0); }}
          labelDisplayedRows={({ page: p }) => `Trang ${p + 1}/${Math.max(totalPages, 1)}`} />
      </Paper>

      <GenerateQuestionsDialog open={generating} periods={periods}
        onClose={() => setGenerating(false)} onDone={() => { setGenerating(false); setStatus("draft"); load(); }} />
      <GeneratedQuestionDrawer item={open} onClose={() => setOpen(null)}
        onChanged={(next) => { setOpen(next); load(); }} />
    </div>
  );
};

export default GeneratedQuestionsPage;
