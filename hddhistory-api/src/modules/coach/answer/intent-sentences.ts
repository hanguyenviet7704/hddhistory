import {
  KgSnapshot,
  KgSnapshotEntity,
  KgSnapshotRelation,
} from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { AnswerDraft } from './answer-draft';
import { dateKey, firstYear, reignStart } from './date-utils';
import { capitalize, rankSentence } from './sentence-templates';
import { otherEnd, relationsOf } from '../retrieval/kg-graph.util';

/**
 * Mỗi loại câu hỏi → các dữ kiện trả lời nó, theo một thực thể chủ đề.
 * Hàm nào cũng trả `true` nếu đã thêm được ít nhất một câu.
 */

const WHO_IN = ['led', 'founded', 'authored', 'initiated', 'enacted', 'declared', 'built'];
const WHO_OUT = ['commissioned_by'];
const WHERE_OUT = ['occurred_at', 'capital_at', 'moved_capital_to', 'native_of', 'border_at'];
const PLACE_IN = ['capital_at', 'moved_capital_to', 'occurred_at'];
const RESULT_OUT = ['resulted_in', 'led_to', 'ended'];
const HOW_IN = ['led'];
const HOW_OUT = ['occurred_at', 'defeated', 'opposed', 'resulted_in', 'ended'];
const ORG_TYPES = ['capital_at', 'founded', 'served', 'part_of', 'ruled_during', 'ruled', 'succeeded'];
const RULER_TYPES = ['founded', 'served', 'ruled', 'ruled_during', 'part_of'];

export function outgoing(id: string, snapshot: KgSnapshot, types: readonly string[]): KgSnapshotRelation[] {
  const rels = snapshot.outgoing.get(id) ?? [];
  return types.flatMap(type => rels.filter(r => r.type === type));
}

export function incoming(id: string, snapshot: KgSnapshot, types: readonly string[]): KgSnapshotRelation[] {
  const rels = snapshot.incoming.get(id) ?? [];
  return types.flatMap(type => rels.filter(r => r.type === type));
}

function withDescription(core: string, entity: KgSnapshotEntity): string {
  const desc = entity.description?.trim().replace(/[\s.]+$/u, '');
  return desc ? `${core}. ${capitalize(desc)}` : core;
}

function addAll(d: AnswerDraft, relations: KgSnapshotRelation[], max = 3): boolean {
  let added = 0;
  for (const relation of relations) {
    if (added >= max) break;
    if (d.relation(relation)) added += 1;
  }
  return added > 0;
}

export function answerWho(d: AnswerDraft, id: string): boolean {
  const s = d.snapshot;
  if (s.entities.get(id)?.type === 'figure') return d.profile(id);
  return addAll(d, [...incoming(id, s, WHO_IN), ...outgoing(id, s, WHO_OUT)]);
}

export function answerWhen(d: AnswerDraft, id: string): boolean {
  return d.when(id) || d.profile(id);
}

export function answerWhere(d: AnswerDraft, id: string): boolean {
  const s = d.snapshot;
  if (s.entities.get(id)?.type === 'place') {
    const profile = d.profile(id);
    // Nơi từng là kinh đô: nói các triều đóng đô, bỏ các sự kiện diễn ra ở đó.
    const capitals = incoming(id, s, ['capital_at', 'moved_capital_to']);
    const rels = capitals.length ? capitals : incoming(id, s, PLACE_IN);
    return addAll(d, rels) || profile;
  }
  return addAll(d, outgoing(id, s, WHERE_OUT));
}

/** "Kinh đô ở đâu": quan hệ đóng đô của bất kỳ chủ đề nào, trước mọi thứ khác. */
export function answerCapital(d: AnswerDraft, subjects: readonly string[]): boolean {
  const s = d.snapshot;
  return addAll(d, subjects.flatMap(id => outgoing(id, s, ['capital_at', 'moved_capital_to'])));
}

export function answerWhichOrg(d: AnswerDraft, id: string): boolean {
  const s = d.snapshot;
  const orgs = relationsOf(id, s).filter(
    r => ORG_TYPES.includes(r.type) && s.entities.get(otherEnd(r, id))?.type === 'organization',
  );
  return addAll(d, orgs);
}

/** Kết quả: quan hệ dẫn tới/kết thúc, rồi phần (part_of) muộn nhất của sự kiện. */
export function answerResult(d: AnswerDraft, id: string): boolean {
  const s = d.snapshot;
  let ok = addAll(d, outgoing(id, s, RESULT_OUT));
  const parts = incoming(id, s, ['part_of'])
    .map(r => ({ id: r.head, year: dateKey(s.entities.get(r.head)?.date) }))
    .filter(p => p.year !== null)
    .sort((a, b) => b.year! - a.year!);
  if (parts.length) {
    const anchor = s.entities.get(id)!;
    const last = s.entities.get(parts[0].id)!;
    const n = d.ledger.profile(last.id)!;
    ok = d.custom(withDescription(rankSentence(last, anchor, 'last', 'sự kiện'), last), n) || ok;
  }
  return ok;
}

export function answerHow(d: AnswerDraft, id: string): boolean {
  const s = d.snapshot;
  const profile = d.profile(id);
  const rels = addAll(d, [...incoming(id, s, HOW_IN), ...outgoing(id, s, HOW_OUT)], 3);
  return profile || rels;
}

const RULER_CUE = / (vua|hoàng đế|ngôi|trị vì|chúa|vương) /;

/**
 * "Vua đầu tiên/cuối cùng của X": so năm bắt đầu trị vì của các nhân vật nối
 * với X; câu không hỏi về vua thì so năm của các sự kiện nối với X.
 */
export function answerRank(
  d: AnswerDraft,
  id: string,
  rank: 'first' | 'last',
  paddedQuestion: string,
): boolean {
  const s = d.snapshot;
  const anchor = s.entities.get(id);
  if (!anchor) return false;
  const wantRuler = RULER_CUE.test(paddedQuestion);
  const pool = relationsOf(id, s)
    .filter(r => !wantRuler || RULER_TYPES.includes(r.type))
    .map(r => s.entities.get(otherEnd(r, id))!)
    .filter(e => (wantRuler ? e.type === 'figure' : e.type === 'event'))
    .map(e => ({ e, year: wantRuler ? reignStart(e.date) : firstYear(e.date) }))
    .filter(x => x.year !== null);
  if (!pool.length) return false;
  pool.sort((a, b) => (rank === 'first' ? a.year! - b.year! : b.year! - a.year!));
  const pick = pool[0].e;
  const n = d.ledger.profile(pick.id)!;
  const role = wantRuler ? 'vua trị vì' : 'sự kiện';
  return d.custom(withDescription(rankSentence(pick, anchor, rank, role), pick), n);
}

/**
 * Quan hệ theo động từ của câu hỏi. Quan hệ tới một seed khác luôn được nói;
 * quan hệ tới thực thể ngoài câu hỏi chỉ khi `broad` (câu đếm, hoặc chưa có
 * câu nào) — không thì "đóng đô tại Thăng Long" kéo theo mọi triều đóng đô ở đó.
 */
export function answerVerbs(
  d: AnswerDraft,
  subjects: readonly string[],
  seeds: readonly string[],
  types: readonly string[],
  broad: boolean,
): boolean {
  if (!types.length) return false;
  const s = d.snapshot;
  const seedSet = new Set(seeds);
  const rels = subjects
    .flatMap(id => relationsOf(id, s).map(r => ({ r, id })))
    .filter(x => types.includes(x.r.type));
  const paired = rels.filter(x => seedSet.has(otherEnd(x.r, x.id))).map(x => x.r);
  const ok = addAll(d, paired);
  if (!broad && (ok || d.count)) return ok;
  return addAll(d, rels.map(x => x.r).filter(r => !paired.includes(r))) || ok;
}
