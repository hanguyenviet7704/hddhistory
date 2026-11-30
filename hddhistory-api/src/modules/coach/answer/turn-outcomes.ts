import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';

import { composeAnswer } from './answer-composer';
import {
  COACH_NO_SEED_ANSWER,
  COACH_OUT_OF_SCOPE_ANSWER,
  insufficientAnswer,
} from './fallback-answer';
import { LinkOutcome } from './link-question';
import { CoachTurnStatus } from '../enum/coach.enum';
import { ICoachFact } from '../interface/coach.interface';
import { buildFacts, DEFAULT_MAX_FACTS } from '../retrieval/fact-builder';
import { displayName, existingIds, topNeighbours } from '../retrieval/kg-graph.util';
import {
  openingEntityIds,
  suggestionsForContext,
  suggestionsForEntities,
} from '../retrieval/suggestions';

/** Tối đa gợi ý hỏi tiếp. */
export const MAX_FOLLOW_UPS = 3;

/** Kết quả của một lượt, trước khi lưu. */
export interface TurnOutcome {
  status: CoachTurnStatus;
  answer: string;
  facts: ICoachFact[];
  citedFacts: number[];
  followUpEntityIds: string[];
  suggestions: string[];
}

export interface ConversationEntities {
  lastEntityIds?: readonly string[] | null;
  contextEntityIds?: readonly string[] | null;
}

function withFollowUps(
  base: Omit<TurnOutcome, 'followUpEntityIds' | 'suggestions'>,
  followUps: string[],
  snapshot: KgSnapshot,
): TurnOutcome {
  return {
    ...base,
    followUpEntityIds: followUps,
    suggestions: suggestionsForEntities(followUps, snapshot),
  };
}

/**
 * Một lượt hỏi, thuần và tất định: seed → dữ kiện → câu trả lời từ mẫu câu.
 * Gợi ý hỏi tiếp = láng giềng bậc cao của các chủ đề (không trùng chủ đề).
 */
export function buildTurnOutcome(
  question: string,
  link: LinkOutcome,
  conversation: ConversationEntities,
  snapshot: KgSnapshot,
): TurnOutcome {
  if (link.outOfScope) {
    return {
      status: CoachTurnStatus.OUT_OF_SCOPE,
      answer: COACH_OUT_OF_SCOPE_ANSWER,
      facts: [],
      citedFacts: [],
      followUpEntityIds: [],
      suggestions: suggestionsForContext(conversation.contextEntityIds ?? [], snapshot),
    };
  }

  if (!link.seeds.length) {
    const context = existingIds(
      [...(conversation.lastEntityIds ?? []), ...(conversation.contextEntityIds ?? [])],
      snapshot,
      MAX_FOLLOW_UPS,
    );
    const followUps = context.length ? context : openingEntityIds(snapshot);
    return withFollowUps(
      { status: CoachTurnStatus.NO_DATA, answer: COACH_NO_SEED_ANSWER, facts: [], citedFacts: [] },
      followUps,
      snapshot,
    );
  }

  const base = buildFacts(link.seeds, snapshot, { maxFacts: DEFAULT_MAX_FACTS });
  const composed = composeAnswer(question, link.seeds, snapshot, base);
  const subjects = composed.subjects;
  const followUps = topNeighbours(subjects, snapshot, MAX_FOLLOW_UPS, subjects);

  if (composed.status === 'insufficient') {
    return withFollowUps(
      {
        status: CoachTurnStatus.NO_DATA,
        answer: insufficientAnswer(
          followUps.map(id => displayName(snapshot.entities.get(id)!)),
        ),
        facts: composed.facts,
        citedFacts: [],
      },
      followUps,
      snapshot,
    );
  }

  return withFollowUps(
    {
      status: CoachTurnStatus.ANSWERED,
      answer: composed.answer,
      facts: composed.facts,
      citedFacts: composed.citedFacts,
    },
    followUps,
    snapshot,
  );
}
