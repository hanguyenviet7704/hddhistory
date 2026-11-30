import { KgSnapshotRelation } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { AnswerDraft } from './answer-draft';
import { QuestionIntent, yearsIn } from './question-rules';
import { labelOf, nameOf } from './sentence-templates';
import { profileText, relationText } from '../retrieval/fact-text';
import { otherEnd, relationsOf } from '../retrieval/kg-graph.util';

/**
 * Tiền đề của câu hỏi so với đồ thị — phần làm được bằng luật:
 * - câu nêu hai thực thể A, B và một động từ (vd "đánh bại"): đồ thị có quan
 *   hệ A–B loại đó không; không có mà A có quan hệ loại đó với C khác → câu
 *   hỏi có tiền đề sai, nói rõ và đưa dữ kiện đúng ("quân Minh" → "quân Thanh");
 * - câu hỏi đúng/sai nêu một năm không xuất hiện ở đâu trong dữ kiện của A.
 * Không làm được: tiền đề sai về một thuộc tính không có trong đồ thị, hay sai
 * nằm ở lời mô tả thay vì ở tên (xem W1-REPORT).
 */
export interface PremiseResult {
  /** Đã trả lời xong phần đúng/sai — bộ ghép chỉ bổ sung. */
  handled: boolean;
}

function between(a: string, others: Set<string>, d: AnswerDraft): KgSnapshotRelation[] {
  return relationsOf(a, d.snapshot).filter(r => others.has(otherEnd(r, a)));
}

/** Năm của câu hỏi có nằm trong chữ dữ kiện quanh A không. */
function missingYears(question: string, ids: readonly string[], d: AnswerDraft): string[] {
  const s = d.snapshot;
  const texts = ids.flatMap(id => {
    const entity = s.entities.get(id);
    const own = entity ? [profileText(entity, s)] : [];
    return [
      ...own,
      ...relationsOf(id, s).map(r => {
        const other = s.entities.get(otherEnd(r, id));
        return `${relationText(r, s)} ${other?.date ?? ''} ${other?.description ?? ''}`;
      }),
    ];
  });
  const all = texts.join(' ');
  return yearsIn(question).filter(year => !all.includes(year));
}

export function checkPremise(
  d: AnswerDraft,
  question: string,
  seeds: readonly string[],
  intents: readonly QuestionIntent[],
  verbTypes: readonly string[],
): PremiseResult {
  const yesNo = intents.includes(QuestionIntent.YES_NO);
  const [a, ...rest] = seeds;
  if (!a) return { handled: false };
  const others = new Set(rest);
  const missing = yesNo ? missingYears(question, seeds, d) : [];

  if (rest.length) {
    const pair = between(a, others, d);
    const matching = verbTypes.length ? pair.filter(r => verbTypes.includes(r.type)) : pair;
    const years = yearsIn(question);
    const mentionsYear = (r: KgSnapshotRelation) =>
      years.some(y => relationText(r, d.snapshot).includes(y));
    const alternatives = verbTypes.length
      ? relationsOf(a, d.snapshot)
          .filter(r => verbTypes.includes(r.type) && !seeds.includes(otherEnd(r, a)))
          .sort((x, y) => Number(mentionsYear(y)) - Number(mentionsYear(x)))
      : [];
    const claim = `${nameOf(a, d.snapshot)} ${
      verbTypes.length ? labelOf(verbTypes[0]) : 'có quan hệ với'
    } ${rest.map(id => nameOf(id, d.snapshot)).join(', ')}`;

    if (matching.length) {
      if (yesNo) d.note(missing.length ? 'Đúng một phần theo tư liệu.' : 'Đúng theo tư liệu.');
      matching.forEach(r => d.relation(r));
      if (missing.length) d.note(`Tư liệu không ghi mốc năm ${missing.join(', ')} cho điều này.`);
      return { handled: yesNo };
    }
    if (alternatives.length) {
      d.note(
        yesNo
          ? `Không đúng theo tư liệu: tư liệu không ghi ${claim}.`
          : `Lưu ý: tư liệu không ghi ${claim}.`,
      );
      alternatives.slice(0, 2).forEach(r => d.relation(r));
      return { handled: yesNo };
    }
    if (yesNo) {
      d.note(`Tư liệu không ghi nhận ${claim}, nên không khẳng định được.`);
      if (missing.length) d.note(`Tư liệu cũng không ghi mốc năm ${missing.join(', ')}.`);
      return { handled: false };
    }
    return { handled: false };
  }

  if (yesNo) {
    d.note(
      missing.length
        ? `Tư liệu không ghi mốc năm ${missing.join(', ')} gắn với ${nameOf(a, d.snapshot)}.`
        : 'Tư liệu không có câu khẳng định trực tiếp; đây là những gì tư liệu ghi:',
    );
  }
  return { handled: false };
}
