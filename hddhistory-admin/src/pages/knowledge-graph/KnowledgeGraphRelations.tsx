import React, { useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
} from "@mui/material";

import { knowledgeGraphService } from "../../services/knowledgeGraphService";
import {
  KgAdminMeta,
  KgEntityProfile,
  KgEntitySummary,
  KgRelationKey,
} from "../../types/interface/knowledgeGraph.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { apiErrorMessage } from "../coach/coachLabels";
import { TYPE_LABELS } from "./knowledgeGraphLabels";

interface Props {
  profile: KgEntityProfile;
  meta: KgAdminMeta | null;
  onChanged: () => void;
  onOpen: (id: string) => void;
}

interface Row extends KgRelationKey {
  other: KgEntitySummary;
  outgoing: boolean;
  note?: string;
}

/** Quan hệ của một thực thể: xem, thêm, xoá. Ghi thẳng vào Neo4j qua kg-service. */
const KnowledgeGraphRelations: React.FC<Props> = ({ profile, meta, onChanged, onOpen }) => {
  const { showSuccess, showError } = useNotification();
  const labelOf = useMemo(() => {
    const m = new Map((meta?.relationTypes ?? []).map((r) => [r.id, r.label]));
    return (t: string) => m.get(t) ?? t.replace(/_/g, " ");
  }, [meta]);

  const rows: Row[] = [
    ...profile.outgoing.map((r) => ({
      head: profile.id, type: r.relation, tail: r.entity.id,
      other: r.entity, outgoing: true, note: r.note,
    })),
    ...profile.incoming.map((r) => ({
      head: r.entity.id, type: r.relation, tail: profile.id,
      other: r.entity, outgoing: false, note: r.note,
    })),
  ];

  const [pendingDelete, setPendingDelete] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form thêm quan hệ.
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [relType, setRelType] = useState("");
  const [target, setTarget] = useState<KgEntitySummary | null>(null);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<KgEntitySummary[]>([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(() => {
      knowledgeGraphService
        .search({ q: query.trim() || undefined, limit: 30 })
        .then((list) => !cancelled && setOptions(list.filter((e) => e.id !== profile.id)))
        .catch(() => undefined);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, profile.id]);

  const add = async () => {
    if (!relType || !target) {
      showError("Chọn loại quan hệ và thực thể ở đầu kia");
      return;
    }
    const key =
      direction === "out"
        ? { head: profile.id, type: relType, tail: target.id }
        : { head: target.id, type: relType, tail: profile.id };
    setAdding(true);
    try {
      await knowledgeGraphService.createRelation({ ...key, note: note.trim() || undefined });
      showSuccess("Đã thêm quan hệ");
      setTarget(null);
      setNote("");
      onChanged();
    } catch (err: any) {
      showError(apiErrorMessage(err, "Thêm quan hệ thất bại"));
    } finally {
      setAdding(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const { head, type, tail } = pendingDelete;
      await knowledgeGraphService.deleteRelation({ head, type, tail });
      showSuccess("Đã xoá quan hệ");
      setPendingDelete(null);
      onChanged();
    } catch (err: any) {
      showError(apiErrorMessage(err, "Xoá quan hệ thất bại"));
    } finally {
      setDeleting(false);
    }
  };

  const sentence = (r: Row) =>
    r.outgoing ? (
      <>
        <span className="text-slate-500">{labelOf(r.type)}</span>{" "}
        <EntityLink entity={r.other} onOpen={onOpen} />
      </>
    ) : (
      <>
        <EntityLink entity={r.other} onOpen={onOpen} />{" "}
        <span className="text-slate-500">{labelOf(r.type)}</span>{" "}
        <span className="italic">thực thể này</span>
      </>
    );

  return (
    <div className="space-y-4">
      <ul className="divide-y rounded border text-sm">
        {rows.map((r) => (
          <li key={`${r.head}|${r.type}|${r.tail}`} className="flex items-start gap-2 px-3 py-2">
            <div className="flex-1">
              <div>{sentence(r)}</div>
              {r.note && <div className="text-xs text-slate-500">{r.note}</div>}
            </div>
            <Tooltip title="Xoá quan hệ">
              <IconButton size="small" onClick={() => setPendingDelete(r)} aria-label="Xoá quan hệ">
                ✕
              </IconButton>
            </Tooltip>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="px-3 py-4 text-center text-slate-500">Chưa có quan hệ nào</li>
        )}
      </ul>

      <div className="space-y-3 rounded border border-dashed p-3">
        <div className="text-sm font-medium text-slate-700">Thêm quan hệ</div>
        <div className="flex gap-3">
          <TextField select size="small" label="Chiều" className="w-56" value={direction}
            onChange={(e) => setDirection(e.target.value as "out" | "in")}>
            <MenuItem value="out">{profile.name} → …</MenuItem>
            <MenuItem value="in">… → {profile.name}</MenuItem>
          </TextField>
          <TextField select size="small" label="Loại quan hệ" fullWidth value={relType}
            onChange={(e) => setRelType(e.target.value)}>
            {(meta?.relationTypes ?? []).map((t) => (
              <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>
            ))}
          </TextField>
        </div>
        <Autocomplete<KgEntitySummary>
          size="small" options={options} value={target}
          filterOptions={(x) => x}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          getOptionLabel={(e) => e.name}
          renderOption={(props, e) => (
            <li {...props} key={e.id}>
              {e.name}
              <span className="ml-2 text-xs text-slate-500">
                {TYPE_LABELS[e.type] ?? e.type}{e.date ? ` · ${e.date}` : ""}
              </span>
            </li>
          )}
          onInputChange={(_, v) => setQuery(v)}
          onChange={(_, v) => setTarget(v)}
          renderInput={(params) => (
            <TextField {...params} label="Thực thể ở đầu kia (gõ để tìm)" />
          )}
        />
        {relType && target && (
          <p className="text-sm text-slate-600">
            Sẽ thêm:{" "}
            <strong>{direction === "out" ? profile.name : target.name}</strong>{" "}
            {labelOf(relType)}{" "}
            <strong>{direction === "out" ? target.name : profile.name}</strong>
          </p>
        )}
        <TextField size="small" label="Ghi chú (tuỳ chọn)" fullWidth value={note}
          onChange={(e) => setNote(e.target.value)} />
        <Button variant="outlined" onClick={add} disabled={adding}>
          {adding ? "Đang thêm..." : "Thêm quan hệ"}
        </Button>
      </div>

      <Dialog open={!!pendingDelete} onClose={() => !deleting && setPendingDelete(null)}>
        <DialogTitle>Xoá quan hệ?</DialogTitle>
        <DialogContent>
          {pendingDelete && (
            <p className="text-sm">
              {pendingDelete.outgoing ? profile.name : pendingDelete.other.name}{" "}
              <span className="text-slate-500">{labelOf(pendingDelete.type)}</span>{" "}
              {pendingDelete.outgoing ? pendingDelete.other.name : profile.name}
            </p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Xoá thẳng trong Neo4j; muốn khôi phục thì thêm lại quan hệ.
          </p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)} disabled={deleting}>Huỷ</Button>
          <Button color="error" variant="contained" onClick={confirmDelete} disabled={deleting}>
            {deleting ? "Đang xoá..." : "Xoá"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

const EntityLink: React.FC<{ entity: KgEntitySummary; onOpen: (id: string) => void }> = ({
  entity,
  onOpen,
}) => (
  <button className="cursor-pointer text-blue-600 hover:underline" onClick={() => onOpen(entity.id)}>
    {entity.name}
  </button>
);

export default KnowledgeGraphRelations;
