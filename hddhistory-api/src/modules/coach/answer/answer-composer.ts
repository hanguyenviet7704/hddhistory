import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { AnswerDraft } from './answer-draft';
import { renumberCitations } from './citations';
import { FactLedger } from './fact-ledger';
import {
  answerCapital,
  answerHow,
  answerRank,
  answerResult,
  answerVerbs,
  answerWhen,
  answerWhere,
  answerWhichOrg,
  answerWho,
} from './intent-sentences';
import { checkPremise } from './premise-check';
import { contentTokens, detectIntents, padded, QuestionIntent as Q, verbRelationTypes } from './question-rules';
import { answerRelation, claimsFor, promoteEvent, rankSeeds } from './subject-rules';
import { ICoachFact } from '../interface/coach.interface';
import { relationsOf } from '../retrieval/kg-graph.util';

export interface ComposedAnswer {
  /** `insufficient` = đồ thị không có dữ kiện nào trả lời được. */
  status: 'answered' | 'insufficient';
  answer: string;
  /** Mọi dữ kiện của lượt (gốc + dữ kiện được thêm khi dẫn). */
  facts: ICoachFact[];
  citedFacts: number[];
  /** Thực thể chủ đề (seed + sự kiện được đẩy lên). */
  subjects: string[];
}

type Step = (d: AnswerDraft, id: string) => boolean;

/** Thử từng chủ đề cho tới khi một chủ đề trả lời được bước này. */
function onFirst(d: AnswerDraft, subjects: readonly string[], step: Step): boolean {
  return subjects.some(id => step(d, id));
}

/**
 * Viết câu trả lời từ đồ thị bằng luật + mẫu câu, không LLM.
 *
 * Thứ tự: tiền đề (đúng/sai) → nhận định tranh cãi (đủ mọi nguồn) → quan hệ
 * giữa các thực thể → từng loại câu hỏi → động từ → mặc định (hồ sơ + quan hệ).
 */
export function composeAnswer(
  question: string,
  seeds: readonly string[],
  snapshot: KgSnapshot,
  baseFacts: readonly ICoachFact[],
): ComposedAnswer {
  const intents = detectIntents(question);
  const verbs = verbRelationTypes(question);
  const has = (intent: Q) => intents.includes(intent);
  const ledger = new FactLedger(baseFacts, snapshot);
  const d = new AnswerDraft(snapshot, ledger);
  const promoted = promoteEvent(question, seeds, snapshot, intents);
  const ranked = rankSeeds(question, seeds, snapshot);
  const subjects = promoted ? [promoted, ...ranked.filter(id => id !== promoted)] : ranked;

  const premise = checkPremise(d, question, seeds, intents, verbs);
  for (const claim of claimsFor(subjects, contentTokens(question), snapshot)) d.claim(claim);

  if (!premise.handled) {
    if (has(Q.RELATION) && seeds.length >= 2) answerRelation(d, seeds);
    const rankedAnswer =
      (has(Q.FIRST) && onFirst(d, subjects, (x, id) => answerRank(x, id, 'first', padded(question)))) ||
      (has(Q.LAST) && onFirst(d, subjects, (x, id) => answerRank(x, id, 'last', padded(question))));
    if (has(Q.WHO) && !rankedAnswer) onFirst(d, subjects, answerWho);
    if (has(Q.WHICH_ORG)) onFirst(d, subjects, answerWhichOrg);
    // Mốc năm đã có trong câu trước (quan hệ giữa hai seed, nhận định) thì thôi.
    const hasYear = /\d{3,4}/.test(d.text());
    if (has(Q.WHEN) && !hasYear) onFirst(d, subjects, answerWhen);
    if (has(Q.WHERE)) {
      const capital = verbs.includes('capital_at') && answerCapital(d, subjects);
      if (!capital) onFirst(d, subjects, answerWhere);
    }
    if (has(Q.RESULT)) onFirst(d, subjects, answerResult);
    answerVerbs(d, subjects, seeds, verbs, has(Q.COUNT));
    const relationDone = has(Q.RELATION) && seeds.length >= 2;
    const wantsHow = has(Q.HOW) || has(Q.WHAT) || has(Q.COUNT);
    if (wantsHow && !relationDone && d.count < 2) onFirst(d, subjects, answerHow);
  }

  if (!d.count) {
    // Không loại câu hỏi nào ra dữ kiện: hồ sơ chủ đề + vài quan hệ của nó.
    onFirst(d, subjects, (x, id) => {
      const profile = x.profile(id);
      let rels = false;
      for (const r of relationsOf(id, snapshot).slice(0, 2)) rels = x.relation(r) || rels;
      return profile || rels;
    });
  }

  if (!d.count) {
    return { status: 'insufficient', answer: '', facts: ledger.all, citedFacts: [], subjects };
  }
  const { answer, citedFacts } = renumberCitations(d.text(), ledger.all);
  return { status: 'answered', answer, facts: ledger.all, citedFacts, subjects };
}
