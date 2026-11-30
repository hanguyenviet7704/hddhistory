import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { dayMonthYear, firstYear } from './date-utils';
import { yearsIn } from './question-rules';
import { hasHistoryCue, isFollowUp, mentionsForeignName } from './scope-rules';
import { CoachLinkMethod } from '../enum/coach.enum';
import { linkEntities } from '../retrieval/entity-linker';
import { degree, existingIds } from '../retrieval/kg-graph.util';

export interface LinkOutcome {
  method: CoachLinkMethod;
  seeds: string[];
  outOfScope: boolean;
}

export interface LinkContext {
  lastEntityIds?: readonly string[] | null;
  contextEntityIds?: readonly string[] | null;
}

/**
 * Sự kiện theo ngày trong câu hỏi ("ngày 30 tháng 4 năm 1975"): khớp đúng
 * ngày trước; chỉ có năm thì các sự kiện có mốc bắt đầu đúng năm đó, bậc cao
 * trước (đồ thị biết nhiều hơn về chúng).
 */
export function linkByDate(question: string, snapshot: KgSnapshot, max: number): string[] {
  const events = [...snapshot.entities.values()].filter(e => e.type === 'event' && e.date);
  const exact = dayMonthYear(question);
  if (exact) {
    const hits = events.filter(e => e.date!.includes(exact)).map(e => e.id);
    if (hits.length) return hits.slice(0, max);
  }
  const years = yearsIn(question).map(Number);
  if (!years.length) return [];
  return events
    .filter(e => years.includes(firstYear(e.date) ?? NaN))
    .sort((a, b) => degree(b.id, snapshot) - degree(a.id, snapshot))
    .slice(0, max)
    .map(e => e.id);
}

/**
 * Câu hỏi → seed, chỉ bằng luật (thay bước "Gemini chọn thực thể" cũ):
 * 1. tên / bí danh khớp đồ thị → `match`;
 * 2. tên riêng ngoại (Waterloo…) → ngoài phạm vi;
 * 3. ngày tháng khớp mốc sự kiện → `match`;
 * 4. câu nối tiếp ("ông mất năm nào?") hoặc câu có mùi lịch sử trong một
 *    cuộc trò chuyện đã có thực thể → mượn thực thể đó (`carry`);
 * 5. có mùi lịch sử → `none` (tư liệu chưa có); không → ngoài phạm vi.
 */
export function linkQuestion(
  question: string,
  context: LinkContext,
  snapshot: KgSnapshot,
  maxSeeds: number,
): LinkOutcome {
  const matched = linkEntities(question, snapshot, maxSeeds).entityIds;
  if (matched.length) {
    return { method: CoachLinkMethod.MATCH, seeds: matched, outOfScope: false };
  }
  if (mentionsForeignName(question)) {
    return { method: CoachLinkMethod.NONE, seeds: [], outOfScope: true };
  }
  const byDate = linkByDate(question, snapshot, maxSeeds);
  if (byDate.length) {
    return { method: CoachLinkMethod.MATCH, seeds: byDate, outOfScope: false };
  }

  const history = hasHistoryCue(question);
  if (isFollowUp(question) || history) {
    const last = existingIds(context.lastEntityIds, snapshot, maxSeeds);
    const seeds = last.length
      ? last
      : existingIds(context.contextEntityIds, snapshot, maxSeeds);
    if (seeds.length) {
      return { method: CoachLinkMethod.CARRY, seeds, outOfScope: false };
    }
  }
  return { method: CoachLinkMethod.NONE, seeds: [], outOfScope: !history };
}
