/**
 * Xuất nhân K của đồ thị thật (đúng mã API) + một bộ đối chiếu nhỏ cho người
 * đánh giá offline:
 *
 *   npx ts-node -T scripts/grsr/grsr-export-kernel.ts <outDir>
 *
 * → kernel-real.json  : mọi ô K_ij ≠ 0 (k = 2, mặc định), kèm đường trội nhất
 *   grsr-fixture.json : đồ thị chuỗi 3 nút + kết quả lan truyền trên curriculum thật
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import { learnerItems, realEdges, realKeypoints, SEED_PATH } from './grsr-bench-data';
import { GrsrKernel } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-kernel';
import { propagateFailures } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-propagation';
import {
  GRSR_RELATION_CLASS_TYPES,
  GRSR_V1_PARAMS,
  resolveGrsrParams,
} from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr.params';

const outDir = process.argv[2];
if (!outDir) throw new Error('usage: grsr-export-kernel.ts <outDir>');
fs.mkdirSync(outDir, { recursive: true });

const params = resolveGrsrParams(GRSR_V1_PARAMS); // shipped v1 (documented numbers)
const edges = realEdges();
const kernel = new GrsrKernel(edges, params.classWeights, params.gamma, params.hops);
const nodes = [...new Set(edges.flatMap(e => [e.head, e.tail]))].sort();
const round = (x: number) => Math.round(x * 1e9) / 1e9;

const rows: Record<string, Record<string, unknown>> = {};
let cells = 0;
for (const i of nodes) {
  const row: Record<string, unknown> = {};
  for (const [j, e] of [...kernel.row(i)].sort(([a], [b]) => a.localeCompare(b))) {
    row[j] = { w: round(e.weight), hops: e.hops, via: e.via, cls: e.relationClass };
    cells += 1;
  }
  rows[i] = row;
}
const seedSha = crypto.createHash('sha256').update(fs.readFileSync(SEED_PATH)).digest('hex');
fs.writeFileSync(
  path.join(outDir, 'kernel-real.json'),
  JSON.stringify({
    _meta: {
      source: 'hddhistory-api src/modules/courses/src/modules/spaced-review/grsr/grsr-kernel.ts',
      seed: 'src/modules/knowledge-graph/data/vn_history_seed.json',
      seedSha256: seedSha,
      nodes: nodes.length,
      edges: edges.length,
      nonZeroCells: cells,
      params: { gamma: params.gamma, hops: params.hops, classWeights: params.classWeights },
      relationClassTypes: GRSR_RELATION_CLASS_TYPES,
      note: 'K_ij = sum_{d<=k} gamma^d (Ahat^d)_ij, diag 0, Ahat = D^-1/2 A^W D^-1/2, edges undirected. w rounded to 1e-9. hops/via/cls = dominant walk.',
    },
    rows,
  }),
);

// Bộ đối chiếu 1: chuỗi a—b—c (led_to, resulted_in), γ = 0.5.
const chain = new GrsrKernel(
  [{ head: 'a', type: 'led_to', tail: 'b' }, { head: 'b', type: 'resulted_in', tail: 'c' }],
  params.classWeights, 0.5, 2,
);
// Bộ đối chiếu 2: lan truyền trên curriculum thật từ keypoint đầu tiên có thực thể
// thuộc 1858–1945 (p11_phapthuoc), người học giả lập hạt giống 42.
const now = new Date('2026-11-27T08:00:00Z');
const keypoints = realKeypoints();
const items = learnerItems(keypoints, now, 42);
const source = keypoints.find(k => k.periodId === 'p11_phapthuoc' && k.entityIds.length);
const changes = propagateFailures({
  failedKeypointIds: [source.id],
  reviewedKeypointIds: new Set([source.id]),
  items,
  entitiesByKeypoint: new Map(keypoints.map(k => [k.id, k.entityIds])),
  kernel,
  params,
  now,
});
fs.writeFileSync(
  path.join(outDir, 'grsr-fixture.json'),
  JSON.stringify(
    {
      params,
      chain: {
        edges: [['a', 'led_to', 'b'], ['b', 'resulted_in', 'c']],
        expected: { K_ab: chain.weight('a', 'b'), K_ac: chain.weight('a', 'c'), K_bc: chain.weight('b', 'c') },
      },
      realPropagation: {
        now: now.toISOString(),
        learner: 'learnerItems(curriculum, now, seed 42): S~U[1,60], last review 0-30 days ago',
        source: { id: source.id, title: source.title, entityIds: source.entityIds },
        changes: changes
          .sort((a, b) => b.appliedDelta - a.appliedDelta)
          .map(c => ({
            keypointId: c.keypointId,
            title: keypoints.find(k => k.id === c.keypointId)?.title,
            path: c.link.path, hops: c.link.hops, relationClass: c.link.relationClass,
            appliedDelta: round(c.appliedDelta),
            stabilityBefore: round(c.stabilityBefore), stabilityAfter: round(c.stabilityAfter),
            dueBefore: c.dueBefore.toISOString(), dueAfter: c.dueAfter.toISOString(),
          })),
      },
    },
    null,
    1,
  ),
);
console.log(`kernel-real.json: ${nodes.length} nodes, ${cells} cells; fixture: ${changes.length} changes from ${source.id} "${source.title}"`);
