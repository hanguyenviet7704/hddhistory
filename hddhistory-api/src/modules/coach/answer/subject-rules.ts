import {
  KgSnapshot,
  KgSnapshotClaim,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { AnswerDraft } from './answer-draft';
import { contentTokens, QuestionIntent, withoutCues, yearsIn } from './question-rules';
import { nameOf } from './sentence-templates';
import { tokenize } from '../retrieval/entity-linker';
import { neighbourIds, otherEnd, relationsOf } from '../retrieval/kg-graph.util';

/** Số từ chung tối thiểu để coi một sự kiện láng giềng là chủ đề câu hỏi. */
const PROMOTE_MIN_OVERLAP = 2;
/** Số từ chung tối thiểu giữa câu hỏi và mô tả nhận định tranh cãi. */
const CLAIM_MIN_OVERLAP = 2;

function surfaceTokens(id: string, snapshot: KgSnapshot): Set<string> {
  const entity = snapshot.entities.get(id);
  if (!entity) return new Set();
  return new Set([entity.name, ...entity.aliases].flatMap(tokenize));
}

/**
 * "Lý Công Uẩn DỜI ĐÔ về Thăng Long năm nào?": seed là người và nơi, nhưng
 * câu hỏi về sự kiện "Dời đô từ Hoa Lư ra Thăng Long" nằm cạnh họ. Sự kiện
 * láng giềng có ≥ 2 từ (ngoài tên seed) trùng câu hỏi được đẩy lên làm chủ
 * đề chính; năm trong câu hỏi khớp mốc sự kiện được cộng điểm.
 */
export function promoteEvent(
  question: string,
  seeds: readonly string[],
  snapshot: KgSnapshot,
  intents: readonly QuestionIntent[],
): string | null {
  const types = seeds.map(id => snapshot.entities.get(id)?.type);
  // "Phú Xuân ở đâu?" hỏi về chính nơi đó, không về sự kiện diễn ra ở đó.
  if (types.includes('place') && intents.includes(QuestionIntent.WHERE)) return null;
  const seedWords = new Set(seeds.flatMap(id => [...surfaceTokens(id, snapshot)]));
  const words = new Set(contentTokens(withoutCues(question)).filter(w => !seedWords.has(w)));
  const years = yearsIn(question);
  // Chỉ có năm (không có sự kiện nào trong seed) cũng đủ: "Pháp … năm 1858".
  const yearOnly = !types.includes('event');

  let best: { id: string; score: number } | null = null;
  for (const id of neighbourIds(seeds, snapshot)) {
    const entity = snapshot.entities.get(id);
    if (entity?.type !== 'event') continue;
    const own = surfaceTokens(id, snapshot);
    let score = [...words].filter(w => own.has(w)).length;
    if (years.some(y => (entity.date ?? '').includes(y))) score += yearOnly ? 2 : 1;
    if (score < PROMOTE_MIN_OVERLAP) continue;
    if (!best || score > best.score) best = { id, score };
  }
  return best?.id ?? null;
}

/** Điểm vượt trội tối thiểu để đổi thứ tự seed (mặc định theo vị trí trong câu). */
const RERANK_MARGIN = 2;

/**
 * Seed nào là chủ đề chính: mặc định seed đứng trước; một seed khác có hồ sơ
 * trùng câu hỏi hơn ≥ 2 từ thì lên trước ("Nhà Nguyễn đặt QUỐC HIỆU Việt Nam
 * năm nào?" hỏi về Quốc hiệu Việt Nam, không về nhà Nguyễn).
 */
export function rankSeeds(
  question: string,
  seeds: readonly string[],
  snapshot: KgSnapshot,
): string[] {
  if (seeds.length < 2) return [...seeds];
  const words = new Set(contentTokens(withoutCues(question)));
  const score = (id: string) => {
    const entity = snapshot.entities.get(id);
    if (!entity) return 0;
    const text = [entity.name, ...entity.aliases, entity.description ?? ''].join(' ');
    return new Set(tokenize(text).filter(w => words.has(w))).size;
  };
  const first = score(seeds[0]);
  const best = seeds.slice(1).reduce(
    (top, id) => (score(id) >= first + RERANK_MARGIN && score(id) > top.score ? { id, score: score(id) } : top),
    { id: '', score: -1 },
  );
  return best.id ? [best.id, ...seeds.filter(id => id !== best.id)] : [...seeds];
}

/** Nhận định tranh cãi về chủ đề mà câu hỏi đang chạm tới (≥ 2 từ chung). */
export function claimsFor(
  subjects: readonly string[],
  questionWords: readonly string[],
  snapshot: KgSnapshot,
): KgSnapshotClaim[] {
  const out: KgSnapshotClaim[] = [];
  for (const id of subjects) {
    // Tên chủ đề không tính: "Nguồn gốc của An Dương Vương" không phải câu
    // trả lời cho mọi câu hỏi nhắc "An Dương Vương".
    const name = surfaceTokens(id, snapshot);
    const words = new Set(questionWords.filter(w => !name.has(w)));
    for (const claim of snapshot.claimsByEntity.get(id) ?? []) {
      if (out.includes(claim)) continue;
      const overlap = new Set(contentTokens(claim.description).filter(w => words.has(w)));
      if (overlap.size >= CLAIM_MIN_OVERLAP) out.push(claim);
    }
  }
  return out;
}

/**
 * "A và B có quan hệ gì?": quan hệ trực tiếp; không có thì thực thể chung
 * (A–C và B–C); không có nữa thì nói thẳng là tư liệu không ghi, kèm hồ sơ
 * từng người để người học tự đối chiếu.
 */
export function answerRelation(d: AnswerDraft, seeds: readonly string[]): boolean {
  const s = d.snapshot;
  const [a, b] = seeds;
  const direct = relationsOf(a, s).filter(r => seeds.includes(otherEnd(r, a)));
  if (direct.length) {
    direct.slice(0, 3).forEach(r => d.relation(r));
    return true;
  }

  const fromB = new Set(neighbourIds([b], s));
  const common = neighbourIds([a], s).find(id => fromB.has(id));
  d.note(
    `Tư liệu không ghi quan hệ trực tiếp giữa ${nameOf(a, s)} và ${nameOf(b, s)}.`,
  );
  if (common) {
    d.note(`Cả hai cùng gắn với ${nameOf(common, s)}:`);
    for (const id of [a, b]) {
      const rel = relationsOf(id, s).find(r => otherEnd(r, id) === common);
      if (rel) d.relation(rel);
    }
  }
  d.profile(a);
  d.profile(b);
  return true;
}
