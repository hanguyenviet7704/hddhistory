import React, { useEffect, useState } from "react";
import { Alert, Button, Chip, Drawer, Radio, TextField } from "@mui/material";

import {
  GeneratedQuestion,
  generatedQuestionService,
} from "../../services/generatedQuestionService";
import { useNotification } from "../../utils/hooks/useNotification";
import KeypointPicker, { KeypointOption } from "./KeypointPicker";
import KgPathView from "./KgPathView";
import { STATUS_LABEL, VIOLATION_LABEL } from "./labels";

interface Props {
  item: GeneratedQuestion | null;
  onClose: () => void;
  onChanged: (item: GeneratedQuestion) => void;
}

const emptyOptions = ["", "", "", ""];

/** Xem đường đi KG, sửa câu, chọn keypoint, duyệt hoặc từ chối. */
const GeneratedQuestionDrawer: React.FC<Props> = ({ item, onClose, onChanged }) => {
  const { showSuccess, showError } = useNotification();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(emptyOptions);
  const [answerIndex, setAnswerIndex] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [keypoint, setKeypoint] = useState<KeypointOption | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    const opts = [...item.options, ...emptyOptions].slice(0, 4);
    setQuestion(item.question);
    setOptions(opts);
    setAnswerIndex(Math.max(0, opts.findIndex((o) => o.trim() === item.answer.trim())));
    setExplanation(item.explanation);
    setKeypoint(item.keypointId ? { _id: item.keypointId, title: item.keypoint?.title } : null);
    setReason(item.rejectReason ?? "");
  }, [item]);

  if (!item) return null;
  const approved = item.status === "approved";
  const dirty =
    question !== item.question ||
    explanation !== item.explanation ||
    options.join("\u0000") !== item.options.join("\u0000") ||
    options[answerIndex] !== item.answer ||
    (keypoint?._id ?? null) !== item.keypointId;

  const act = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try {
      const res = await fn();
      onChanged(res?.data ?? res);
      showSuccess(ok);
    } catch (err: any) {
      showError(err?.response?.data?.message ?? "Thao tác thất bại");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    generatedQuestionService.update(item._id, {
      question,
      options,
      answer: options[answerIndex],
      explanation,
      keypointId: keypoint?._id ?? "",
    });

  const approve = () =>
    act(async () => {
      if (dirty) await save();
      return generatedQuestionService.approve(item._id);
    }, "Đã duyệt và đăng vào bài tập của keypoint");

  const v = item.validation;
  return (
    <Drawer anchor="right" open onClose={onClose} PaperProps={{ className: "w-full max-w-2xl" }}>
      <div className="space-y-5 p-6">
        <header className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">Câu hỏi sinh tự động</h2>
          <Chip size="small" label={STATUS_LABEL[item.status]} />
          <span className="ml-auto text-xs text-gray-400">
            {item.model} · {item.promptVersion}
          </span>
        </header>

        <section>
          <p className="mb-2 text-sm font-medium">Đường đi trên đồ thị</p>
          <KgPathView facts={item.facts} edges={item.kgPath} usedFacts={item.usedFacts} />
        </section>

        {v && !v.passed && (
          <Alert severity="error">
            Bộ kiểm tra luật: {v.violations.map((x) => VIOLATION_LABEL(x)).join("; ")}
          </Alert>
        )}
        {v?.warnings?.length ? (
          <Alert severity="warning">{v.warnings.map((x) => VIOLATION_LABEL(x)).join("; ")}</Alert>
        ) : null}

        <TextField label="Câu hỏi" fullWidth multiline minRows={2} value={question}
          disabled={approved} onChange={(e) => setQuestion(e.target.value)} />

        <div className="space-y-2">
          <p className="text-sm font-medium">Phương án (chọn đáp án đúng)</p>
          {options.map((opt, i) => (
            <div key={i} className="flex items-center gap-1">
              <Radio size="small" checked={answerIndex === i} disabled={approved}
                onChange={() => setAnswerIndex(i)} inputProps={{ "aria-label": `Đáp án ${i + 1}` }} />
              <TextField size="small" fullWidth value={opt} disabled={approved}
                onChange={(e) => setOptions((p) => p.map((o, j) => (j === i ? e.target.value : o)))} />
            </div>
          ))}
        </div>

        <TextField label="Giải thích" fullWidth multiline minRows={2} value={explanation}
          disabled={approved} onChange={(e) => setExplanation(e.target.value)} />

        <KeypointPicker value={keypoint} onChange={setKeypoint} disabled={approved}
          helperText={item.keypointOverlap ? `Gợi ý theo ${item.keypointOverlap} thực thể chung với đường đi` : "Chưa có keypoint nào chung thực thể — chọn tay"} />

        {approved ? (
          <Alert severity="success">
            Đã đăng: item {item.publishedLearningItemId}, câu {item.publishedQuestionId}. Sửa tiếp ở
            trang bài tập của keypoint. Khoá đã gắn tag sẽ thấy câu sau lần phát hành tag kế tiếp.
          </Alert>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button variant="contained" onClick={approve} disabled={busy || !keypoint}>
                Duyệt
              </Button>
              <Button onClick={() => act(save, "Đã lưu (về nháp)")} disabled={busy || !dirty}>
                Lưu nháp
              </Button>
              <Button onClick={onClose} disabled={busy}>Đóng</Button>
            </div>
            <div className="flex items-start gap-2">
              <TextField size="small" fullWidth label="Lý do từ chối" value={reason}
                onChange={(e) => setReason(e.target.value)} />
              <Button color="error" disabled={busy}
                onClick={() => act(() => generatedQuestionService.reject(item._id, reason), "Đã từ chối")}>
                Từ chối
              </Button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
};

export default GeneratedQuestionDrawer;
