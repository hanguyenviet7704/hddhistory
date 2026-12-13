import React, { useState } from "react";
import { Autocomplete, Button, Chip, MenuItem, TextField } from "@mui/material";

import { knowledgeGraphService } from "../../services/knowledgeGraphService";
import {
  KgAdminMeta,
  KgEntityProfile,
  KgSource,
} from "../../types/interface/knowledgeGraph.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { apiErrorMessage } from "../coach/coachLabels";
import { TYPE_LABELS } from "./knowledgeGraphLabels";

interface Props {
  /** Có hồ sơ = sửa thực thể đó; không có = thêm thực thể mới. */
  profile?: KgEntityProfile;
  meta: KgAdminMeta | null;
  onSaved: (profile: KgEntityProfile) => void;
}

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((a) => a.trim())
    .filter(Boolean);

/**
 * Thêm hoặc sửa một thực thể. Ghi thẳng vào Neo4j (nguồn chuẩn) qua
 * kg-service; tra cứu, Coach và sinh câu hỏi dùng dữ liệu mới ngay.
 */
const KnowledgeGraphEditForm: React.FC<Props> = ({ profile, meta, onSaved }) => {
  const { showSuccess, showError } = useNotification();
  const creating = !profile;
  const [id, setId] = useState("");
  const [name, setName] = useState(profile?.name ?? "");
  const [type, setType] = useState(profile?.type ?? "event");
  const [periodId, setPeriodId] = useState(profile?.period?.id ?? "");
  const [aliases, setAliases] = useState((profile?.aliases ?? []).join("\n"));
  const [date, setDate] = useState(profile?.date ?? "");
  const [description, setDescription] = useState(profile?.description ?? "");
  const [note, setNote] = useState(profile?.note ?? "");
  const [sourceIds, setSourceIds] = useState<string[]>(
    (profile?.sources ?? []).map((s) => s.id),
  );
  const [saving, setSaving] = useState(false);

  const sources = meta?.sources ?? profile?.sources ?? [];
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const typeOptions = meta?.entityTypes.length
    ? meta.entityTypes
    : Object.entries(TYPE_LABELS).map(([k, v]) => ({ id: k, label: v }));

  const save = async () => {
    if (!name.trim()) {
      showError("Tên thực thể không được để trống");
      return;
    }
    const fields = {
      name: name.trim(),
      type,
      aliases: splitLines(aliases),
      date: date.trim(),
      description: description.trim(),
      note: note.trim(),
      periodId: periodId || null,
      sourceIds,
    };
    setSaving(true);
    try {
      const saved = creating
        ? await knowledgeGraphService.createEntity({
            ...fields,
            id: id.trim() || undefined,
          })
        : await knowledgeGraphService.updateEntity(profile.id, fields);
      showSuccess(
        creating
          ? `Đã thêm thực thể "${saved.name}" (${saved.id})`
          : "Đã lưu vào đồ thị; Coach và lịch ôn dùng dữ liệu mới ngay",
      );
      onSaved(saved);
    } catch (err: any) {
      showError(apiErrorMessage(err, creating ? "Thêm thực thể thất bại" : "Lưu thực thể thất bại"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <TextField label="Tên" size="small" fullWidth required value={name}
        onChange={(e) => setName(e.target.value)} />
      {creating && (
        <TextField label="Id (tuỳ chọn)" size="small" fullWidth value={id}
          onChange={(e) => setId(e.target.value)}
          helperText="Chữ thường không dấu, số và dấu gạch dưới. Để trống thì tự sinh từ tên; không đổi được sau khi tạo." />
      )}
      <div className="flex gap-3">
        <TextField select label="Loại" size="small" className="w-48" value={type}
          onChange={(e) => setType(e.target.value)}>
          {typeOptions.map((t) => (
            <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>
          ))}
        </TextField>
        <TextField select label="Thời kỳ" size="small" fullWidth value={periodId}
          onChange={(e) => setPeriodId(e.target.value)}>
          <MenuItem value="">Không gắn thời kỳ</MenuItem>
          {(meta?.periods ?? (profile?.period ? [profile.period] : [])).map((p) => (
            <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
          ))}
        </TextField>
      </div>
      <TextField label="Tên gọi khác (mỗi dòng một tên)" size="small" fullWidth
        multiline minRows={2} value={aliases}
        onChange={(e) => setAliases(e.target.value)} />
      <TextField label="Mốc thời gian" size="small" fullWidth value={date}
        placeholder="ví dụ: ngày 21/12/1873; sinh năm 1837, mất năm 1917"
        onChange={(e) => setDate(e.target.value)} />
      <TextField label="Mô tả" size="small" fullWidth multiline minRows={3}
        value={description} onChange={(e) => setDescription(e.target.value)} />
      <Autocomplete<KgSource, true>
        multiple size="small" options={sources}
        value={sourceIds.map((sid) => sourceById.get(sid) ?? { id: sid, title: sid })}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        getOptionLabel={(s) => s.title}
        onChange={(_, v) => setSourceIds(v.map((s) => s.id))}
        renderTags={(value, getTagProps) =>
          value.map((s, i) => (
            <Chip {...getTagProps({ index: i })} key={s.id} size="small" label={s.title} />
          ))
        }
        renderInput={(params) => <TextField {...params} label="Nguồn" />}
      />
      <TextField label="Ghi chú của người soạn" size="small" fullWidth multiline
        minRows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="text-xs text-slate-500">
        Lưu thẳng vào Neo4j, nguồn chuẩn của đồ thị. Muốn có bản lưu trong git
        thì chạy <code>uv run kg-export</code> trong kg-service.
      </p>
      <Button variant="contained" onClick={save} disabled={saving}>
        {saving ? "Đang lưu..." : creating ? "Thêm thực thể" : "Lưu thay đổi"}
      </Button>
    </div>
  );
};

export default KnowledgeGraphEditForm;
