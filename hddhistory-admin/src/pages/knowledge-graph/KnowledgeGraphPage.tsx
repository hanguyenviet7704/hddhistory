import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  TextField,
} from "@mui/material";

import { knowledgeGraphService } from "../../services/knowledgeGraphService";
import {
  KgAdminMeta,
  KgEntitySummary,
  KgPeriod,
} from "../../types/interface/knowledgeGraph.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { apiErrorMessage } from "../coach/coachLabels";
import KnowledgeGraphDrawer from "./KnowledgeGraphDrawer";
import KnowledgeGraphEditForm from "./KnowledgeGraphEditForm";
import { TYPE_LABELS } from "./knowledgeGraphLabels";

/**
 * Tra cứu và sửa đồ thị tri thức: thêm/sửa thực thể, thêm/xoá quan hệ.
 * Neo4j là nguồn chuẩn; mỗi lần lưu ghi thẳng vào đó qua kg-service.
 */
const KnowledgeGraphPage: React.FC = () => {
  const { showSuccess, showError } = useNotification();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [periods, setPeriods] = useState<KgPeriod[]>([]);
  const [rows, setRows] = useState<KgEntitySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [meta, setMeta] = useState<KgAdminMeta | null>(null);
  const [creating, setCreating] = useState(false);

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(
        await knowledgeGraphService.search({
          q: q.trim() || undefined,
          type: type || undefined,
          periodId: periodId || undefined,
          limit: 100,
        }),
      );
    } catch (err: any) {
      setError(apiErrorMessage(err, "Không tìm được thực thể"));
    } finally {
      setLoading(false);
    }
  }, [q, type, periodId]);

  useEffect(() => {
    knowledgeGraphService
      .getOverview()
      .then((o) => setPeriods(o.periods))
      .catch(() => undefined);
    knowledgeGraphService
      .getMeta()
      .then(setMeta)
      .catch((err) => showError(apiErrorMessage(err, "Không tải được danh mục sửa đồ thị")));
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = async () => {
    try {
      const r = await knowledgeGraphService.refreshSnapshot();
      showSuccess(`Đã nạp lại đồ thị từ Neo4j (${r.entities} thực thể)`);
    } catch (err: any) {
      showError(apiErrorMessage(err, "Nạp lại bản chụp thất bại"));
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Đồ thị tri thức</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Tra cứu (gõ không dấu vẫn khớp), thêm và sửa thực thể, thêm hoặc xoá
            quan hệ. Mọi thay đổi ghi thẳng vào Neo4j, nguồn chuẩn của đồ thị;
            Coach và sinh câu hỏi dùng dữ liệu mới ngay.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outlined" onClick={refresh}>Nạp lại từ Neo4j</Button>
          <Button variant="outlined" onClick={() => navigate("/knowledge-graph/extract")}>
            Trích từ văn bản
          </Button>
          <Button variant="contained" onClick={() => setCreating(true)} disabled={!meta}>
            Thêm thực thể
          </Button>
        </div>
      </div>

      <Paper className="flex flex-wrap items-center gap-3 p-4">
        <TextField size="small" label="Tìm theo tên" value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()} />
        <TextField select size="small" label="Loại" value={type} className="w-40"
          onChange={(e) => setType(e.target.value)}>
          <MenuItem value="">Tất cả</MenuItem>
          {Object.entries(TYPE_LABELS).map(([k, v]) => (
            <MenuItem key={k} value={k}>{v}</MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Thời kỳ" value={periodId} className="w-60"
          onChange={(e) => setPeriodId(e.target.value)}>
          <MenuItem value="">Tất cả</MenuItem>
          {periods.map((p) => (
            <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
          ))}
        </TextField>
        <Button variant="contained" onClick={search} disabled={loading}>Tìm</Button>
      </Paper>

      {error && <Alert severity="error">{error}</Alert>}
      <Paper className="overflow-x-auto">
        {loading ? (
          <div className="flex justify-center p-6"><CircularProgress size={28} /></div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3">Tên</th><th className="p-3">Loại</th>
                <th className="p-3">Mốc thời gian</th><th className="p-3">Mô tả</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="cursor-pointer border-t hover:bg-slate-50"
                  onClick={() => setSelected(r.id)}>
                  <td className="p-3 font-medium">{r.name}</td>
                  <td className="p-3">{TYPE_LABELS[r.type] ?? r.type}</td>
                  <td className="p-3">{r.date ?? ""}</td>
                  <td className="max-w-md truncate p-3 text-slate-500">{r.description ?? ""}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="p-6 text-center text-slate-500">
                  Không có thực thể nào
                </td></tr>
              )}
            </tbody>
          </table>
        )}
      </Paper>

      <KnowledgeGraphDrawer entityId={selected} meta={meta}
        onClose={() => setSelected(null)} onChanged={search} onOpen={setSelected} />

      <Dialog open={creating} onClose={() => setCreating(false)} fullWidth maxWidth="sm">
        <DialogTitle>Thêm thực thể</DialogTitle>
        <DialogContent>
          <div className="pt-2">
            <KnowledgeGraphEditForm
              meta={meta}
              onSaved={(p) => {
                setCreating(false);
                search();
                setSelected(p.id);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default KnowledgeGraphPage;
