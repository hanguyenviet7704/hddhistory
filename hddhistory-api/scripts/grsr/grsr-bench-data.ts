/**
 * Dữ liệu cho đo độ trễ / xuất nhân GRSR — không chạm DB:
 * đồ thị thật (seed vn_history), keypoint thật (curriculum), đồ thị tổng hợp
 * Barabási–Albert (m = 2, loại quan hệ rút theo tần suất thật) và một người
 * học giả lập có trạng thái FSRS ngẫu nhiên cho mọi keypoint.
 */
import * as fs from 'fs';
import * as path from 'path';

import { IGrsrEdge } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-kernel';

const ROOT = path.join(__dirname, '..', '..');
export const SEED_PATH = path.join(
  ROOT,
  'src/modules/knowledge-graph/data/vn_history_seed.json',
);
const CURRICULUM_PATH = path.join(ROOT, 'scripts/data/vn-history-curriculum.json');
const DAY_MS = 86_400_000;

/** PRNG có hạt giống (mulberry32) — chạy lại ra đúng số liệu. */
export const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface IBenchKeypoint {
  id: string;
  title: string;
  entityIds: string[];
  periodId: string | null;
}

export const realEdges = (): IGrsrEdge[] => {
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  return seed.relations.map((r: any) => ({ head: r.head, type: r.relation, tail: r.tail }));
};

export const realEntityPeriods = (): Map<string, string> => {
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  return new Map(seed.entities.map((e: any) => [e.id, e.period_id]));
};

export const realKeypoints = (): IBenchKeypoint[] => {
  const data = JSON.parse(fs.readFileSync(CURRICULUM_PATH, 'utf8'));
  const out: IBenchKeypoint[] = [];
  for (const cat of data.categories) {
    for (const course of cat.courses) {
      for (const lesson of course.lessons) {
        for (const kp of lesson.keypoints) {
          out.push({
            id: `kp${String(out.length).padStart(4, '0')}`,
            title: kp.titleVi,
            entityIds: kp.entityIds ?? [],
            periodId: cat.periodId ?? null,
          });
        }
      }
    }
  }
  return out;
};

/** BA m = 2; loại quan hệ rút theo tần suất của đồ thị thật. */
export const baEdges = (n: number, seed: number): IGrsrEdge[] => {
  const rand = rng(seed);
  const types = realEdges().map(e => e.type);
  const edges: IGrsrEdge[] = [];
  const ends: number[] = [0, 1];
  edges.push({ head: 'n0', type: types[0], tail: 'n1' });
  for (let v = 2; v < n; v += 1) {
    const picked = new Set<number>();
    while (picked.size < Math.min(2, v)) picked.add(ends[Math.floor(rand() * ends.length)]);
    for (const u of picked) {
      edges.push({ head: `n${v}`, type: types[Math.floor(rand() * types.length)], tail: `n${u}` });
      ends.push(u, v);
    }
  }
  return edges;
};

/** Keypoint tổng hợp: mỗi keypoint 2 thực thể ngẫu nhiên. */
export const syntheticKeypoints = (n: number, count: number, seed: number): IBenchKeypoint[] => {
  const rand = rng(seed + 1);
  return Array.from({ length: count }, (_, i) => ({
    id: `kp${i}`,
    title: `kp${i}`,
    entityIds: [`n${Math.floor(rand() * n)}`, `n${Math.floor(rand() * n)}`],
    periodId: `p${i % 12}`,
  }));
};

/** Người học đã ôn mọi keypoint: S ~ U[1, 60] ngày, ôn lần cuối 0–30 ngày trước. */
export const learnerItems = (keypoints: IBenchKeypoint[], now: Date, seed: number) => {
  const rand = rng(seed + 2);
  return keypoints.map(kp => {
    const last = now.getTime() - rand() * 30 * DAY_MS;
    const s = 1 + rand() * 59;
    return {
      keypointId: kp.id,
      dueAt: new Date(last + s * DAY_MS),
      fsrsStability: s,
      fsrsDifficulty: 1 + rand() * 9,
      fsrsState: 2,
      fsrsReps: 3,
      fsrsLapses: 0,
      fsrsLastReview: new Date(last),
    };
  });
};
