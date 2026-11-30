import { ICoachFact } from '../interface/coach.interface';

/**
 * Một nhóm marker dẫn nguồn: `[F3]`, `[3]`, `[F1, F3]`, `[f2; F5]`. Prompt
 * yêu cầu `[F{n}]`, nhưng LLM hay gộp hoặc bỏ chữ F — đọc rộng thì đỡ phải
 * loại một câu trả lời đúng chỉ vì cách viết marker.
 */
export const CITATION_GROUP_RE =
  /\[\s*F?\s*\d+(?:\s*[,;]\s*F?\s*\d+)*\s*\]/gi;

function numbersIn(group: string): number[] {
  return (group.match(/\d+/g) ?? []).map(Number);
}

/** Mọi số hiệu dữ kiện trong các marker, theo thứ tự xuất hiện (có lặp). */
export function citationNumbers(answer: string): number[] {
  return (answer.match(CITATION_GROUP_RE) ?? []).flatMap(numbersIn);
}

/** Câu trả lời đã bỏ hết marker — cho các phép kiểm tra số và tên. */
export function stripCitations(answer: string): string {
  return answer.replace(CITATION_GROUP_RE, ' ');
}

/** Gom khoảng trắng thừa mà việc bỏ/thay marker để lại. */
function tidy(text: string): string {
  return text
    .replace(/[ \t]+([.,;:!?…)])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Đánh số lại dữ kiện theo thứ tự được dẫn LẦN ĐẦU trong câu trả lời:
 * `[F7] … [F2] … [F7]` → `[1] … [2] … [1]`, `citedFacts = [7, 2]`.
 * Marker trỏ tới dữ kiện không có bị bỏ; nhóm `[F1, F3]` thành `[1][2]`.
 */
export function renumberCitations(
  answer: string,
  facts: readonly ICoachFact[],
): { answer: string; citedFacts: number[] } {
  const valid = new Set(facts.map(fact => fact.n));
  const order: number[] = [];

  const rewritten = answer.replace(CITATION_GROUP_RE, group => {
    const markers: number[] = [];
    for (const n of numbersIn(group)) {
      if (!valid.has(n)) continue;
      if (!order.includes(n)) order.push(n);
      const k = order.indexOf(n) + 1;
      if (!markers.includes(k)) markers.push(k);
    }
    return markers.map(k => `[${k}]`).join('');
  });

  return { answer: tidy(rewritten), citedFacts: order };
}
