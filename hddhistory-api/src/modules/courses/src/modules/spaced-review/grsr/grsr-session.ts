import { State } from 'ts-fsrs';

import { GrsrKernel } from './grsr-kernel';
import {
  dayMs,
  daysSince,
  fsrsStateOf,
  GrsrItemLike,
  nextStabilities,
  recallAt,
} from './grsr-memory';
import { indexByEntity, linksFrom } from './grsr-propagation';
import { strongestTargets } from './grsr-targets';
import { GrsrSessionRule, IGrsrParams } from './grsr.params';
import { IFsrsState } from '../fsrs/fsrs-scheduler';
import { FSRS_DEFAULT_WEIGHTS } from '../fsrs/fsrs.params';

export type GrsrSessionItem = GrsrItemLike & { dueAt: Date };

export interface IGrsrCandidate {
  item: GrsrSessionItem;
  /** Số câu sẽ hỏi cho keypoint này (n_q ≤ 2). */
  questionCount: number;
  /** Thời kỳ lịch sử (từ thực thể của keypoint); null → không tính tải. */
  periodId: string | null;
}

export interface IGrsrPick {
  keypointId: string;
  gain: number;
  ownGain: number;
  cascadeGain: number;
  costSeconds: number;
}

export interface IGrsrSession {
  picks: IGrsrPick[];
  budgetSeconds: number;
  usedSeconds: number;
}

/**
 * Trạng thái để ước lượng (không lưu): FSRS có sẵn → dùng; chỉ có lịch sử
 * Leitner → khởi tạo từ Leitner; vừa học, chưa ôn → thẻ "một lần Good" với
 * S_0 = w_2, D_0(3) = w_4 − e^{2w_5} + 1, học lúc `dueAt − 1 ngày`.
 */
export const beliefOf = (
  item: GrsrSessionItem,
  now: Date,
  weights?: readonly number[] | null,
): IFsrsState => {
  const known = fsrsStateOf(item, now);
  if (known) return known;
  const w = weights?.length ? weights : FSRS_DEFAULT_WEIGHTS;

  return {
    fsrsStability: w[2],
    fsrsDifficulty: Math.min(10, Math.max(1, w[4] - Math.exp(2 * w[5]) + 1)),
    fsrsState: State.Review,
    fsrsReps: 1,
    fsrsLapses: 0,
    fsrsLastReview: new Date(new Date(item.dueAt).getTime() - dayMs()),
  };
};

/**
 * Lợi ích kỳ vọng của việc ôn i hôm nay, nhìn tới t + Δt:
 *   g_i = R̄⁺_i − R_i(t+Δt) + (1 − R_i(t)) Σ_j [R(t_j+Δt, S_j) − R(t_j+Δt, (1 − min(ακ_ij, ρ_max)) S_j)]
 *   R̄⁺_i = R_i(t)·R(Δt, S'_r) + (1 − R_i(t))·R(Δt, S'_f)
 */
export const gainOf = (args: {
  candidate: IGrsrCandidate;
  others: ReadonlyMap<string, IFsrsState>;
  entitiesByKeypoint: ReadonlyMap<string, readonly string[]>;
  keypointsByEntity: ReadonlyMap<string, readonly string[]>;
  kernel: GrsrKernel;
  params: IGrsrParams;
  now: Date;
  weights?: readonly number[] | null;
}): { own: number; cascade: number } => {
  const { candidate, params, now, weights } = args;
  const dt = params.horizonDays;
  const state = beliefOf(candidate.item, now, weights);
  const ti = daysSince(state, now);
  const r = recallAt(ti, state.fsrsStability, weights);
  const next = nextStabilities(state, now, weights, params.targetRetention);
  const rPlus =
    r * recallAt(dt, next.good, weights) +
    (1 - r) * recallAt(dt, next.again, weights);
  const own = rPlus - recallAt(ti + dt, state.fsrsStability, weights);

  let cascade = 0;
  const id = candidate.item.keypointId;
  const links = linksFrom(
    id,
    args.entitiesByKeypoint.get(id) ?? [],
    args.keypointsByEntity,
    args.kernel,
    params,
  );
  const kept = strongestTargets(
    links,
    target => args.others.has(target),
    params.maxTargetsPerFailure,
  );
  for (const [target, link] of kept) {
    const sj = args.others.get(target);
    if (!sj) continue;
    const tj = daysSince(sj, now) + dt;
    const cut = Math.min(params.alpha * link.weight, params.rhoMax);
    cascade +=
      recallAt(tj, sj.fsrsStability, weights) -
      recallAt(tj, (1 - cut) * sj.fsrsStability, weights);
  }

  return { own, cascade: (1 - r) * cascade };
};

/**
 * Chọn phiên: max Σ g_i − β·CognitiveLoad  s.t. Σ c_i ≤ T_max, tham lam theo
 * (g_i − β·δLoad_i) / c_i. c_i = n_q,i · τ̄; CognitiveLoad = số thời kỳ khác
 * nhau trong phiên − 1. Ứng viên = các keypoint đến hạn (cùng tập với lịch cũ).
 */
export const buildSession = (args: {
  candidates: readonly IGrsrCandidate[];
  /** Mọi dòng lịch của người học (cho phần lợi ích dây chuyền). */
  allItems: readonly GrsrSessionItem[];
  entitiesByKeypoint: ReadonlyMap<string, readonly string[]>;
  kernel: GrsrKernel;
  params: IGrsrParams;
  secondsPerQuestion: number;
  now: Date;
  weights?: readonly number[] | null;
}): IGrsrSession => {
  const { params, now } = args;
  const others = new Map<string, IFsrsState>();
  for (const item of args.allItems) {
    const state = fsrsStateOf(item, now);
    if (state) others.set(item.keypointId, state);
  }
  const keypointsByEntity = indexByEntity(others.keys(), args.entitiesByKeypoint);

  const scored = args.candidates.map(candidate => {
    const g = gainOf({ ...args, candidate, others, keypointsByEntity });
    const cost = Math.max(1, candidate.questionCount) * args.secondsPerQuestion;

    return { candidate, own: g.own, cascade: g.cascade, cost };
  });

  const picks: IGrsrPick[] = [];
  const periods = new Set<string>();
  let used = 0;
  const left = new Set(scored);
  // due_first: lấy theo thứ tự ứng viên (đã xếp theo hạn) tới khi hết ngân sách.
  const dueFirst = params.sessionRule === GrsrSessionRule.DUE_FIRST;
  while (left.size) {
    let best: (typeof scored)[number] | null = null;
    let bestScore = -Infinity;
    for (const s of left) {
      if (used + s.cost > params.budgetSeconds) continue;
      if (dueFirst) {
        best = s;
        break;
      }
      const p = s.candidate.periodId;
      const extra = p && periods.size > 0 && !periods.has(p) ? 1 : 0;
      const score = (s.own + s.cascade - params.beta * extra) / s.cost;
      if (score > bestScore) [best, bestScore] = [s, score];
    }
    if (!best) break;
    left.delete(best);
    used += best.cost;
    if (best.candidate.periodId) periods.add(best.candidate.periodId);
    picks.push({
      keypointId: best.candidate.item.keypointId,
      gain: best.own + best.cascade,
      ownGain: best.own,
      cascadeGain: best.cascade,
      costSeconds: best.cost,
    });
  }

  return { picks, budgetSeconds: params.budgetSeconds, usedSeconds: used };
};
