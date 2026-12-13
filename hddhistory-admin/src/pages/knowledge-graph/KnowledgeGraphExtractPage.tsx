import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  TextField,
} from "@mui/material";

import { knowledgeGraphService } from "../../services/knowledgeGraphService";
import {
  KgAdminMeta,
  KgExtractEntity,
  KgExtractPreview,
  KgExtractRelation,
} from "../../types/interface/knowledgeGraph.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { apiErrorMessage } from "../coach/coachLabels";
import { TYPE_LABELS } from "./knowledgeGraphLabels";

const MAX_TEXT = 6000;

/** Cách xử lý một thực thể "gần giống" thực thể đã có. */
type SimilarMode = "create" | "merge";

interface WriteReport {
  created: number;
  skipped: string[];
  failed: string[];
}

/**
 * Trích thực thể/quan hệ từ một đoạn văn bằng LLM, rồi để người duyệt chọn
 * mục nào được ghi vào đồ thị. LLM chỉ đề xuất; không có gì được ghi trước
 * khi bấm "Ghi các mục đã chọn".
 */
const KnowledgeGraphExtractPage: React.FC = () => {
  const navigate = useNavigate();
  const { showSuccess, showError } = useNotification();

  const [meta, setMeta] = useState<KgAdminMeta | null>(null);
  const [text, setText] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [writing, setWriting] = useState(false);
  const [preview, setPreview] = useState<KgExtractPreview | null>(null);
  const [pickedEntities, setPickedEntities] = useState<Set<number>>(new Set());
  const [pickedRelations, setPickedRelations] = useState<Set<number>>(
    new Set(),
  );
  const [similarMode, setSimilarMode] = useState<Record<number, SimilarMode>>(
    {},
  );
  const [report, setReport] = useState<WriteReport | null>(null);

  useEffect(() => {
    knowledgeGraphService
      .getMeta()
      .then(setMeta)
      .catch((e) => showError(apiErrorMessage(e, "Không tải được danh mục")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typeLabel = (id: string) =>
    meta?.entityTypes.find((t) => t.id === id)?.label ??
    TYPE_LABELS[id] ??
    id;
  const relationLabel = (id: string) =>
    meta?.relationTypes.find((t) => t.id === id)?.label ?? id;

  const handleExtract = async () => {
    setExtracting(true);
    setReport(null);
    try {
      const result = await knowledgeGraphService.extractPreview({
        text: text.trim(),
        sourceId: sourceId || undefined,
      });
      setPreview(result);
      setPickedEntities(
        new Set(
          result.entities
            .map((e, i) => (e.status === "new" ? i : -1))
            .filter((i) => i >= 0),
        ),
      );
      setPickedRelations(
        new Set(
          result.relations
            .map((r, i) => (r.status === "new" ? i : -1))
            .filter((i) => i >= 0),
        ),
      );
      setSimilarMode({});
    } catch (e) {
      showError(apiErrorMessage(e, "Không trích được. Thử lại sau ít phút."));
    } finally {
      setExtracting(false);
    }
  };

  const toggle = (
    set: Set<number>,
    setter: (s: Set<number>) => void,
    index: number,
  ) => {
    const next = new Set(set);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setter(next);
  };

  const selectedCount = pickedEntities.size + pickedRelations.size;

  const handleWrite = async () => {
    if (!preview) return;
    setWriting(true);
    const result: WriteReport = { created: 0, skipped: [], failed: [] };
    // Tên -> id thực thể, để nối quan hệ với thực thể vừa tạo hoặc đã gộp.
    const idByName = new Map<string, string>();
    const sourceIds = sourceId ? [sourceId] : undefined;

    for (let i = 0; i < preview.entities.length; i++) {
      const entity = preview.entities[i];
      if (entity.status === "existing" && entity.matchIds[0]) {
        idByName.set(entity.name, entity.matchIds[0]);
      }
      if (!pickedEntities.has(i)) continue;
      if (entity.status === "similar" && similarMode[i] === "merge") {
        if (entity.matchIds[0]) idByName.set(entity.name, entity.matchIds[0]);
        result.skipped.push(`${entity.name}: gộp vào thực thể đã có`);
        continue;
      }
      try {
        const created = await knowledgeGraphService.createEntity({
          name: entity.name,
          type: entity.type,
          aliases: entity.aliases,
          description: entity.description,
          date: entity.date || undefined,
          periodId: periodId || undefined,
          sourceIds,
        });
        idByName.set(entity.name, created.id);
        result.created += 1;
      } catch (e: any) {
        if (e?.response?.status === 409) {
          result.skipped.push(`${entity.name}: đã có`);
        } else {
          result.failed.push(
            `${entity.name}: ${apiErrorMessage(e, "lỗi không rõ")}`,
          );
        }
      }
    }

    for (let i = 0; i < preview.relations.length; i++) {
      const rel = preview.relations[i];
      if (!pickedRelations.has(i)) continue;
      const label = `${rel.head.name} → ${rel.tail.name}`;
      const head = rel.head.id ?? idByName.get(rel.head.name);
      const tail = rel.tail.id ?? idByName.get(rel.tail.name);
      if (!head || !tail) {
        result.skipped.push(`${label}: chưa có thực thể ở một đầu`);
        continue;
      }
      try {
        await knowledgeGraphService.createRelation({
          head,
          type: rel.relation,
          tail,
          sourceIds,
          note: `Trích: ${rel.quote}`.slice(0, 500),
        });
        result.created += 1;
      } catch (e: any) {
        if (e?.response?.status === 409) {
          result.skipped.push(`${label}: đã có`);
        } else {
          result.failed.push(
            `${label}: ${apiErrorMessage(e, "lỗi không rõ")}`,
          );
        }
      }
    }

    setWriting(false);
    setReport(result);
    if (result.failed.length === 0) {
      showSuccess(`Đã ghi ${result.created} mục`);
    } else {
      showError(`Ghi ${result.created} mục, ${result.failed.length} lỗi`);
    }
  };

  const entityName = useMemo(
    () => (e: KgExtractEntity) => (
      <span className="font-medium">
        {e.name}{" "}
        <Chip size="small" label={typeLabel(e.type)} className="ml-1" />
      </span>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [meta],
  );

  const relationDisabled = (r: KgExtractRelation) =>
    r.status === "duplicate" || r.status === "inverse_duplicate";

  return (
    <div className="p-6 space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Trích đồ thị từ văn bản</h1>
        <Button onClick={() => navigate("/knowledge-graph")}>Quay lại</Button>
      </div>

      <Alert severity="info">
        LLM chỉ đề xuất. Mỗi mục kèm câu trích nguyên văn để đối chiếu; mục
        trùng với đồ thị hiện có được tô mờ và không ghi lại.
      </Alert>

      <Paper className="p-4 space-y-3">
        <TextField
          label="Đoạn văn (sách giáo khoa, tài liệu…)"
          multiline
          minRows={6}
          fullWidth
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
          helperText={`${text.length}/${MAX_TEXT} ký tự`}
        />
        <div className="flex gap-3">
          <TextField
            select
            size="small"
            label="Nguồn"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="min-w-[260px]"
          >
            <MenuItem value="">(không gắn nguồn)</MenuItem>
            {meta?.sources.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.title}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Thời kỳ cho thực thể mới"
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="min-w-[260px]"
          >
            <MenuItem value="">(không gán)</MenuItem>
            {meta?.periods.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            onClick={handleExtract}
            disabled={extracting || text.trim().length < 20}
          >
            {extracting ? <CircularProgress size={20} /> : "Trích"}
          </Button>
        </div>
      </Paper>

      {preview && (
        <>
          <Paper className="p-4">
            <h2 className="font-semibold mb-2">
              Thực thể ({preview.entities.length})
            </h2>
            {preview.entities.length === 0 && (
              <p className="text-gray-500">Không có thực thể nào.</p>
            )}
            {preview.entities.map((e, i) => {
              const muted = e.status === "existing";
              return (
                <div
                  key={`e-${i}`}
                  className={`flex gap-2 py-2 border-b ${muted ? "opacity-50" : ""}`}
                >
                  <Checkbox
                    checked={pickedEntities.has(i)}
                    disabled={muted}
                    onChange={() =>
                      toggle(pickedEntities, setPickedEntities, i)
                    }
                  />
                  <div className="flex-1 text-sm">
                    {entityName(e)}
                    {e.status === "existing" && (
                      <Chip
                        size="small"
                        label="Đã có"
                        className="ml-2"
                        color="default"
                      />
                    )}
                    {e.status === "similar" && (
                      <Chip
                        size="small"
                        label="Gần giống thực thể đã có"
                        className="ml-2"
                        color="warning"
                      />
                    )}
                    {e.description && (
                      <div className="text-gray-700">{e.description}</div>
                    )}
                    <div className="text-gray-500 italic">“{e.quote}”</div>
                    {e.note && <div className="text-amber-700">{e.note}</div>}
                    {e.status === "similar" && (
                      <TextField
                        select
                        size="small"
                        className="mt-1 min-w-[320px]"
                        value={similarMode[i] ?? "create"}
                        onChange={(ev) =>
                          setSimilarMode({
                            ...similarMode,
                            [i]: ev.target.value as SimilarMode,
                          })
                        }
                      >
                        <MenuItem value="create">
                          Tạo mới (đây là thực thể khác)
                        </MenuItem>
                        <MenuItem value="merge">
                          Gộp vào thực thể đã có ({e.matchIds[0] ?? "?"})
                        </MenuItem>
                      </TextField>
                    )}
                  </div>
                </div>
              );
            })}
          </Paper>

          <Paper className="p-4">
            <h2 className="font-semibold mb-2">
              Quan hệ ({preview.relations.length})
            </h2>
            {preview.relations.length === 0 && (
              <p className="text-gray-500">Không có quan hệ nào.</p>
            )}
            {preview.relations.map((r, i) => {
              const disabled = relationDisabled(r);
              return (
                <div
                  key={`r-${i}`}
                  className={`flex gap-2 py-2 border-b ${disabled ? "opacity-50" : ""}`}
                >
                  <Checkbox
                    checked={pickedRelations.has(i)}
                    disabled={disabled}
                    onChange={() =>
                      toggle(pickedRelations, setPickedRelations, i)
                    }
                  />
                  <div className="flex-1 text-sm">
                    <span className="font-medium">
                      {r.head.name} —[{relationLabel(r.relation)}]→{" "}
                      {r.tail.name}
                    </span>
                    {r.status === "duplicate" && (
                      <Chip size="small" label="Đã có" className="ml-2" />
                    )}
                    {r.status === "inverse_duplicate" && (
                      <Chip
                        size="small"
                        label="Đã có chiều ngược"
                        className="ml-2"
                      />
                    )}
                    {r.status === "needs_review" && (
                      <Chip
                        size="small"
                        label="Cần xem lại"
                        color="warning"
                        className="ml-2"
                      />
                    )}
                    {r.otherRelationsBetween &&
                      r.otherRelationsBetween.length > 0 && (
                        <div className="text-amber-700">
                          Hai thực thể này đã có quan hệ khác:{" "}
                          {r.otherRelationsBetween
                            .map(relationLabel)
                            .join(", ")}
                        </div>
                      )}
                    <div className="text-gray-500 italic">“{r.quote}”</div>
                  </div>
                </div>
              );
            })}
          </Paper>

          {preview.rejected.length > 0 && (
            <Paper className="p-4">
              <h2 className="font-semibold mb-2">
                Bị loại tự động ({preview.rejected.length})
              </h2>
              {preview.rejected.map((r, i) => (
                <div key={`x-${i}`} className="text-sm py-1 border-b">
                  <span className="font-medium">
                    {r.kind === "entity"
                      ? r.item?.name
                      : `${r.item?.head ?? ""} → ${r.item?.tail ?? ""}`}
                  </span>
                  <span className="text-red-700"> — {r.reasons.join("; ")}</span>
                </div>
              ))}
            </Paper>
          )}

          <div className="flex items-center gap-3">
            <Button
              variant="contained"
              onClick={handleWrite}
              disabled={writing || selectedCount === 0}
            >
              {writing ? (
                <CircularProgress size={20} />
              ) : (
                `Ghi các mục đã chọn (${selectedCount})`
              )}
            </Button>
          </div>
        </>
      )}

      {report && (
        <Alert severity={report.failed.length ? "warning" : "success"}>
          Đã ghi {report.created} mục.
          {report.skipped.length > 0 && (
            <div>Bỏ qua: {report.skipped.join("; ")}</div>
          )}
          {report.failed.length > 0 && (
            <div>Lỗi: {report.failed.join("; ")}</div>
          )}
        </Alert>
      )}
    </div>
  );
};

export default KnowledgeGraphExtractPage;
