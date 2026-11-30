import { GrsrKernel } from './grsr-kernel';
import {
  dayMs,
  fsrsStateOf,
  GrsrItemLike,
  intervalDays,
} from './grsr-memory';
import { strongestTargets } from './grsr-targets';
import { IGrsrParams } from './grsr.params';
import { IFsrsState } from '../fsrs/fsrs-scheduler';

/** Lớp ghi log khi hai keypoint chung một thực thể (0 bước). */
export const SHARED_ENTITY_CLASS = 'shared_entity';

export interface IGrsrLink {
  sourceKeypointId: string;
  /** κ_st = max_{a∈E_s, b∈E_t} K̃_ab. */
  weight: number;
  /** Đường thực thể trội nhất: [a], [a, b] hoặc [a, m, b]. */
  path: string[];
  hops: number;
  relationClass: string;
}

export interface IGrsrChange {
  keypointId: string;
  itemId: string | null;
  /** Nguồn đóng góp nhiều nhất. */
  link: IGrsrLink;
  /** Số keypoint sai cùng đẩy keypoint này. */
  sourceCount: number;
  /** ΔS_t = α Σ_s κ_st (chưa kẹp). */
  deltaS: number;
  /** min(ΔS_t, ρ_max) — phần độ bền thực sự bị trừ. */
  appliedDelta: number;
  stabilityBefore: number;
  stabilityAfter: number;
  dueBefore: Date;
  dueAfter: Date;
  /** Trạng thái FSRS mới (chỉ độ bền đổi; D, số lần ôn giữ nguyên). */
  fsrs: IFsrsState;
}

/**
 * Mức liên kết κ giữa một keypoint nguồn (vừa sai) và từng keypoint khác của
 * người học, qua thực thể: K̃_ab = K_ab khi a ≠ b; khi a = b (hai keypoint
 * nhắc cùng thực thể) K̃_aa = sharedEntityWeight / √m_a, m_a = số keypoint của
 * người học nhắc tới a (kể cả nguồn) — chuẩn hoá như D^{-1/2} của nhân, để một
 * thực thể "trục" như "Pháp" không kéo cả trăm keypoint. Lấy max trên các cặp
 * thực thể (keypoint nhiều thực thể không bị đếm nhiều lần).
 */
export const linksFrom = (
  sourceKeypointId: string,
  sourceEntities: readonly string[],
  keypointsByEntity: ReadonlyMap<string, readonly string[]>,
  kernel: GrsrKernel,
  params: IGrsrParams,
): Map<string, IGrsrLink> => {
  const best = new Map<string, IGrsrLink>();
  const offer = (target: string, link: IGrsrLink) => {
    if (target === sourceKeypointId) return;
    const cur = best.get(target);
    if (!cur || link.weight > cur.weight) best.set(target, link);
  };

  for (const a of new Set(sourceEntities)) {
    const sharing = keypointsByEntity.get(a) ?? [];
    const m = sharing.length + (sharing.includes(sourceKeypointId) ? 0 : 1);
    const shared = params.sharedEntityWeight / Math.sqrt(m);
    for (const target of sharing) {
      offer(target, {
        sourceKeypointId,
        weight: shared,
        path: [a],
        hops: 0,
        relationClass: SHARED_ENTITY_CLASS,
      });
    }
    for (const [b, entry] of kernel.row(a)) {
      const targets = keypointsByEntity.get(b);
      if (!targets?.length) continue;
      const path = entry.via ? [a, entry.via, b] : [a, b];
      for (const target of targets) {
        offer(target, {
          sourceKeypointId,
          weight: entry.weight,
          path,
          hops: entry.hops,
          relationClass: entry.relationClass,
        });
      }
    }
  }

  return best;
};

/** Thực thể → các keypoint (của người học) nhắc tới nó. */
export const indexByEntity = (
  keypointIds: Iterable<string>,
  entitiesByKeypoint: ReadonlyMap<string, readonly string[]>,
): Map<string, string[]> => {
  const index = new Map<string, string[]>();
  for (const keypointId of keypointIds) {
    for (const entity of new Set(entitiesByKeypoint.get(keypointId) ?? [])) {
      const list = index.get(entity);
      if (list) list.push(keypointId);
      else index.set(entity, [keypointId]);
    }
  }

  return index;
};

/**
 * Lan truyền khi trả lời sai (GRSR). Với mỗi keypoint t khác của người học:
 *   ΔS_t = α Σ_{s∈F} κ_st
 *   S_t ← S_t (1 − min(ΔS_t, ρ_max))
 *   due_t ← min(due_t, max(now + 1 ngày, last_t + I(S_t)))   — không bao giờ lùi
 * Bỏ keypoint chưa ôn lần nào; mỗi nguồn đẩy ≤ κ_max đích mạnh nhất; bỏ phần trừ < ε.
 */
export const propagateFailures = (args: {
  failedKeypointIds: readonly string[];
  /** Keypoint đã được chấm trong lần nộp này — không lan truyền vào. */
  reviewedKeypointIds: ReadonlySet<string>;
  items: ReadonlyArray<GrsrItemLike & { _id?: unknown; dueAt: Date }>;
  entitiesByKeypoint: ReadonlyMap<string, readonly string[]>;
  kernel: GrsrKernel;
  params: IGrsrParams;
  now: Date;
  weights?: readonly number[] | null;
}): IGrsrChange[] => {
  const { items, params, now } = args;
  const targets = items.filter(
    item => !args.reviewedKeypointIds.has(item.keypointId),
  );
  const index = indexByEntity(
    targets.map(item => item.keypointId),
    args.entitiesByKeypoint,
  );

  const states = new Map(
    targets.map(item => [item.keypointId, fsrsStateOf(item, now)] as const),
  );
  const sum = new Map<string, { delta: number; best: IGrsrLink; n: number }>();
  for (const source of new Set(args.failedKeypointIds)) {
    const entities = args.entitiesByKeypoint.get(source) ?? [];
    const links = linksFrom(source, entities, index, args.kernel, params);
    const kept = strongestTargets(
      links,
      target => Boolean(states.get(target)),
      params.maxTargetsPerFailure,
    );
    for (const [target, link] of kept) {
      const add = params.alpha * link.weight;
      const cur = sum.get(target);
      if (!cur) sum.set(target, { delta: add, best: link, n: 1 });
      else {
        cur.delta += add;
        cur.n += 1;
        if (link.weight > cur.best.weight) cur.best = link;
      }
    }
  }

  const changes: IGrsrChange[] = [];
  const earliest = now.getTime() + dayMs();
  for (const item of targets) {
    const hit = sum.get(item.keypointId);
    if (!hit) continue;
    const applied = Math.min(hit.delta, params.rhoMax);
    if (applied < params.minDelta) continue;
    const state = states.get(item.keypointId);
    if (!state) continue;

    const stabilityAfter = state.fsrsStability * (1 - applied);
    const last = new Date(state.fsrsLastReview).getTime();
    const ivl = intervalDays(stabilityAfter, params.targetRetention, args.weights);
    const dueBefore = new Date(item.dueAt);
    const recomputed = Math.max(earliest, last + ivl * dayMs());
    const dueAfter = new Date(Math.min(dueBefore.getTime(), recomputed));

    changes.push({
      keypointId: item.keypointId,
      itemId: item._id ? String(item._id) : null,
      link: hit.best,
      sourceCount: hit.n,
      deltaS: hit.delta,
      appliedDelta: applied,
      stabilityBefore: state.fsrsStability,
      stabilityAfter,
      dueBefore,
      dueAfter,
      fsrs: { ...state, fsrsStability: stabilityAfter },
    });
  }

  return changes;
};
