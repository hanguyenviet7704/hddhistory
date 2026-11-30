import React from "react";
import { Chip } from "@mui/material";

import { KgPathEdge } from "../../services/generatedQuestionService";

/** "Đầu (ngày) — nhãn → Đuôi (ngày)" → ba phần; dạng lạ thì giữ nguyên. */
const splitFact = (fact: string) => {
  const dash = fact.indexOf(" — ");
  const arrow = fact.indexOf(" → ", dash + 3);
  if (dash < 0 || arrow < 0) return null;
  return {
    head: fact.slice(0, dash),
    label: fact.slice(dash + 3, arrow),
    tail: fact.slice(arrow + 3),
  };
};

interface Props {
  facts: string[];
  edges: KgPathEdge[];
  usedFacts?: number[];
}

/**
 * Đường đi trên đồ thị mà câu hỏi được sinh ra từ đó: mỗi dữ kiện một hàng
 * "thực thể —quan hệ→ thực thể", đánh số [1], [2] như trong prompt. Dữ kiện
 * mô hình khai đã dùng được tô đậm.
 */
const KgPathView: React.FC<Props> = ({ facts, edges, usedFacts = [] }) => (
  <ol className="space-y-2">
    {facts.map((fact, i) => {
      const parts = splitFact(fact);
      const used = usedFacts.includes(i + 1);
      const edge = edges[i];
      return (
        <li
          key={i}
          className={`flex flex-wrap items-center gap-1.5 rounded border px-2 py-1.5 text-sm ${
            used ? "border-indigo-300 bg-indigo-50" : "border-gray-200"
          }`}
          title={edge ? `${edge.head} —${edge.relation}→ ${edge.tail}` : undefined}
        >
          <span className="mr-1 font-mono text-xs text-gray-500">[{i + 1}]</span>
          {parts ? (
            <>
              <Chip size="small" label={parts.head} />
              <span className="text-xs text-gray-600">— {parts.label} →</span>
              <Chip size="small" label={parts.tail} />
            </>
          ) : (
            <span>{fact}</span>
          )}
          {used && <span className="ml-auto text-xs text-indigo-600">đã dùng</span>}
        </li>
      );
    })}
  </ol>
);

export default KgPathView;
