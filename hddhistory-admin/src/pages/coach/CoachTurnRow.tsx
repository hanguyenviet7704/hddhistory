import React, { useMemo, useState } from "react";
import { Button, IconButton, TableCell, TableRow } from "@mui/material";
import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";

import { CoachAdminTurnView } from "../../types/interface/coach.interface";
import { formatTime, linkMethodLabel, StatusBadge } from "./coachLabels";

/** Số cột của bảng — dòng chi tiết trải hết chiều ngang. */
export const TURN_TABLE_COLUMNS = 8;

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
    {children}
  </div>
);

const entityNames = (turn: CoachAdminTurnView) =>
  turn.entities.map((entity) => entity.name).join(", ");

const CoachTurnRow: React.FC<{ turn: CoachAdminTurnView }> = ({ turn }) => {
  const [open, setOpen] = useState(false);
  const [showAllFacts, setShowAllFacts] = useState(false);

  // `facts` đã được đánh số lại 1..k còn `allFacts` giữ số gốc, nên nhận ra
  // dữ kiện nào được dẫn bằng nội dung chứ không bằng số.
  const citedTexts = useMemo(
    () => new Set(turn.facts.map((fact) => fact.text)),
    [turn.facts],
  );

  const names = entityNames(turn);

  return (
    <>
      <TableRow
        hover
        className={open ? "bg-slate-50" : undefined}
        sx={{ "& > td": { verticalAlign: "top" } }}
      >
        <TableCell padding="checkbox">
          <IconButton
            size="small"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Thu gọn chi tiết" : "Xem chi tiết"}
            aria-expanded={open}
          >
            {open ? (
              <ChevronDownIcon className="h-4 w-4" />
            ) : (
              <ChevronRightIcon className="h-4 w-4" />
            )}
          </IconButton>
        </TableCell>
        <TableCell className="whitespace-nowrap text-slate-600">
          {formatTime(turn.createdAt)}
        </TableCell>
        <TableCell sx={{ minWidth: 200, maxWidth: 320 }}>
          <div className="line-clamp-3 text-slate-900" title={turn.question}>
            {turn.question}
          </div>
        </TableCell>
        <TableCell>
          <StatusBadge status={turn.status} />
        </TableCell>
        <TableCell sx={{ minWidth: 120, maxWidth: 200 }}>
          {names ? (
            <span className="text-slate-700">{names}</span>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </TableCell>
        <TableCell sx={{ minWidth: 220, maxWidth: 380 }}>
          <div className="line-clamp-2 text-slate-600" title={turn.answer}>
            {turn.answer || "—"}
          </div>
        </TableCell>
        <TableCell className="whitespace-nowrap text-slate-600">
          {turn.model ?? "—"}
        </TableCell>
        <TableCell align="right" className="whitespace-nowrap text-slate-600">
          {turn.latencyMs.toLocaleString("vi-VN")}
        </TableCell>
      </TableRow>

      {open && (
        <TableRow>
          <TableCell colSpan={TURN_TABLE_COLUMNS} className="bg-slate-50">
            <div className="grid grid-cols-1 gap-4 py-2 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                <div>
                  <SectionTitle>Câu hỏi</SectionTitle>
                  <p className="whitespace-pre-wrap text-sm text-slate-900">
                    {turn.question}
                  </p>
                </div>
                <div>
                  <SectionTitle>Câu trả lời</SectionTitle>
                  <p className="whitespace-pre-wrap rounded-lg bg-white p-3 text-sm leading-relaxed text-slate-800">
                    {turn.answer || "—"}
                  </p>
                </div>

                <div>
                  <SectionTitle>
                    Dữ kiện được dẫn ({turn.facts.length})
                  </SectionTitle>
                  {turn.facts.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Câu trả lời không dẫn dữ kiện nào.
                    </p>
                  ) : (
                    <ol className="space-y-1 text-sm">
                      {turn.facts.map((fact) => (
                        <li key={fact.n} className="flex gap-2">
                          <span className="font-mono text-slate-500">
                            [{fact.n}]
                          </span>
                          <span className="text-slate-800">
                            {fact.text}
                            {fact.sources.length > 0 && (
                              <span className="text-slate-500">
                                {" "}
                                — nguồn: {fact.sources.join("; ")}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <SectionTitle>
                      Toàn bộ dữ kiện đã đưa cho model ({turn.allFacts.length})
                    </SectionTitle>
                    {turn.allFacts.length > 0 && (
                      <Button
                        size="small"
                        onClick={() => setShowAllFacts((value) => !value)}
                        sx={{ mb: 0.5 }}
                      >
                        {showAllFacts ? "Ẩn" : "Xem"}
                      </Button>
                    )}
                  </div>
                  {turn.allFacts.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Không có dữ kiện nào — đồ thị không tìm ra thực thể cho
                      câu hỏi này.
                    </p>
                  ) : (
                    showAllFacts && (
                      <ol className="max-h-80 space-y-1 overflow-auto rounded-lg bg-white p-3 text-xs">
                        {turn.allFacts.map((fact) => {
                          const cited = citedTexts.has(fact.text);
                          return (
                            <li key={fact.n} className="flex gap-2">
                              <span className="shrink-0 font-mono text-slate-500">
                                F{fact.n}
                              </span>
                              <span
                                className={
                                  cited
                                    ? "font-medium text-slate-900"
                                    : "text-slate-600"
                                }
                              >
                                {fact.text}
                                {cited && (
                                  <span className="ml-2 rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-700">
                                    đã dẫn
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <SectionTitle>Nhận diện thực thể</SectionTitle>
                  <p className="text-slate-800">
                    {linkMethodLabel(turn.linkMethod)}{" "}
                    <span className="font-mono text-xs text-slate-500">
                      ({turn.linkMethod})
                    </span>
                  </p>
                  <p className="mt-1 text-slate-600">{names || "—"}</p>
                </div>

                <div>
                  <SectionTitle>
                    Lỗi kiểm tra ({turn.validationErrors.length})
                  </SectionTitle>
                  {turn.validationErrors.length === 0 ? (
                    <p className="text-slate-500">Không có lỗi.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-5 text-amber-800">
                      {turn.validationErrors.map((message, index) => (
                        <li key={index}>{message}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {turn.followUps.length > 0 && (
                  <div>
                    <SectionTitle>Gợi ý hỏi tiếp</SectionTitle>
                    <p className="text-slate-700">
                      {turn.followUps.map((entity) => entity.name).join(", ")}
                    </p>
                  </div>
                )}

                {turn.suggestions.length > 0 && (
                  <div>
                    <SectionTitle>Câu hỏi gợi ý</SectionTitle>
                    <ul className="list-disc space-y-1 pl-5 text-slate-700">
                      {turn.suggestions.map((suggestion, index) => (
                        <li key={index}>{suggestion}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-0.5 break-all text-xs text-slate-500">
                  <div>Người dùng: {turn.userId}</div>
                  <div>Hội thoại: {turn.conversationId}</div>
                  <div>Lượt: {turn.id}</div>
                </div>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
};

export default CoachTurnRow;
