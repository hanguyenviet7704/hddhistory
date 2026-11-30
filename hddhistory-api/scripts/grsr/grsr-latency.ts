/**
 * Đo độ trễ của mã GRSR thật (không DB, không mạng): dựng nhân, một lần lan
 * truyền khi sai, một lần dựng phiên. Đồ thị thật + đồ thị BA 10^2..10^5.
 *
 *   npx ts-node -T scripts/grsr/grsr-latency.ts real 200      # một cỡ, in JSON
 *   npx ts-node -T scripts/grsr/grsr-latency.ts --all <outDir> # mọi cỡ → csv + md
 *
 * Mỗi cỡ chạy trong một tiến trình riêng để peak RSS không lẫn nhau.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import {
  baEdges,
  learnerItems,
  realEdges,
  realEntityPeriods,
  realKeypoints,
  rng,
  syntheticKeypoints,
} from './grsr-bench-data';
import { GrsrKernel } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-kernel';
import { propagateFailures } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-propagation';
import { buildSession } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr-session';
import { GRSR_V1_PARAMS, resolveGrsrParams } from '../../src/modules/courses/src/modules/spaced-review/grsr/grsr.params';

const SIZES = ['real', '100', '1000', '10000', '100000'];
const now = new Date('2026-11-27T08:00:00Z');
const ms = (t0: bigint) => Number(process.hrtime.bigint() - t0) / 1e6;
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

const measure = (size: string, runs: number) => {
  const params = resolveGrsrParams(GRSR_V1_PARAMS); // shipped v1 (documented numbers)
  const edges = size === 'real' ? realEdges() : baEdges(Number(size), 42);
  const n = size === 'real' ? 344 : Number(size);
  const keypoints =
    size === 'real'
      ? realKeypoints()
      : syntheticKeypoints(n, Math.min(Math.round((n * 817) / 344), 20_000), 42);
  const items = learnerItems(keypoints, now, 42);
  const entitiesByKeypoint = new Map(keypoints.map(k => [k.id, k.entityIds]));
  const periods = size === 'real' ? realEntityPeriods() : null;
  const rand = rng(7);

  let t0 = process.hrtime.bigint();
  const kernel = new GrsrKernel(edges, params.classWeights, params.gamma, params.hops);
  const buildMs = ms(t0);

  const nodes = [...new Set(edges.flatMap(e => [e.head, e.tail]))];
  const cold: number[] = [];
  for (let i = 0; i < Math.min(runs, nodes.length); i += 1) {
    const node = nodes[Math.floor((i * nodes.length) / Math.min(runs, nodes.length))];
    t0 = process.hrtime.bigint();
    kernel.row(node);
    cold.push(ms(t0));
  }

  const linked = keypoints.filter(k => k.entityIds.length);
  const prop: number[] = [];
  let changed = 0;
  for (let i = 0; i < runs + 20; i += 1) {
    const failed = linked[Math.floor(rand() * linked.length)].id;
    t0 = process.hrtime.bigint();
    const out = propagateFailures({
      failedKeypointIds: [failed],
      reviewedKeypointIds: new Set([failed]),
      items,
      entitiesByKeypoint,
      kernel,
      params,
      now,
    });
    if (i >= 20) [prop.push(ms(t0)), (changed += out.length)];
  }

  const sess: number[] = [];
  for (let i = 0; i < runs + 5; i += 1) {
    const due = Array.from({ length: 30 }, () => items[Math.floor(rand() * items.length)]);
    t0 = process.hrtime.bigint();
    buildSession({
      candidates: due.map(item => ({
        item,
        questionCount: 2,
        periodId: periods?.get(entitiesByKeypoint.get(item.keypointId)?.[0] ?? '') ?? null,
      })),
      allItems: items,
      entitiesByKeypoint,
      kernel,
      params,
      secondsPerQuestion: 18,
      now,
    });
    if (i >= 5) sess.push(ms(t0));
  }

  return {
    size, nodes: kernel.nodeCount, edges: edges.length, keypoints: keypoints.length,
    runs, kernelBuildMs: buildMs,
    rowColdP50: pct(cold, 50), rowColdP95: pct(cold, 95),
    propagateP50: pct(prop, 50), propagateP95: pct(prop, 95),
    meanChangedPerFailure: changed / runs,
    sessionP50: pct(sess, 50), sessionP95: pct(sess, 95),
    // macOS/Linux: kilobyte.
    peakRssMb: process.resourceUsage().maxRSS / 1024,
  };
};

const all = (outDir: string) => {
  fs.mkdirSync(outDir, { recursive: true });
  const rows: any[] = [];
  for (const size of SIZES) {
    const runs = size === '100000' ? 100 : 200;
    const res = spawnSync('npx', ['ts-node', '-T', __filename, size, String(runs)], {
      encoding: 'utf8', maxBuffer: 1 << 24, cwd: path.join(__dirname, '..', '..'),
    });
    const line = (res.stdout || '').trim().split('\n').pop() ?? '';
    if (res.status !== 0 || !line.startsWith('{')) {
      console.error(size, 'FAILED', res.stderr?.slice(-2000));
      continue;
    }
    rows.push(JSON.parse(line));
    console.log(line);
  }
  const keys = Object.keys(rows[0]);
  fs.writeFileSync(path.join(outDir, 'latency.csv'),
    [keys.join(','), ...rows.map(r => keys.map(k => r[k]).join(','))].join('\n') + '\n');
  const f = (x: number) => x.toFixed(3);
  const md = [
    '# GRSR latency — real API code (hddhistory-api, `scripts/grsr/grsr-latency.ts`)',
    '',
    `Machine: ${os.cpus()[0]?.model} × ${os.cpus().length}, ${Math.round(os.totalmem() / 2 ** 30)} GB, Node ${process.version}, single thread. Date ${new Date().toISOString().slice(0, 10)}.`,
    'No DB / network: times are the in-memory computation the API runs per request (Mongo reads/writes are extra).',
    'Defaults: α=1, γ=0.5, k=2, ρ_max=0.5, typed W_c, T_max=300 s, τ̄=18 s, 30 due candidates per session.',
    'Synthetic: Barabási–Albert m=2, relation types drawn with real frequencies; learner owns round(n·817/344) keypoints (≤ 20 000), 2 random entities each.',
    '',
    '| graph | nodes | edges | keypoints | kernel build (ms) | K row cold p50/p95 (ms) | propagation p50/p95 (ms) | changed/failure | session p50/p95 (ms) | peak RSS (MB) |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.size} | ${r.nodes} | ${r.edges} | ${r.keypoints} | ${f(r.kernelBuildMs)} | ${f(r.rowColdP50)} / ${f(r.rowColdP95)} | ${f(r.propagateP50)} / ${f(r.propagateP95)} | ${r.meanChangedPerFailure.toFixed(1)} | ${f(r.sessionP50)} / ${f(r.sessionP95)} | ${r.peakRssMb.toFixed(0)} |`),
    '',
    'Propagation = one failed keypoint → kernel rows of its entities (cached after first use) → index of the learner\'s keypoints by entity → ΔS, new due for every affected keypoint.',
    'Session = gains (own + cascade, ts-fsrs for S\'_r/S\'_f) for 30 candidates + greedy under T_max.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'latency.md'), md);
};

if (process.argv[2] === '--all') all(process.argv[3]);
else console.log(JSON.stringify(measure(process.argv[2] ?? 'real', Number(process.argv[3] ?? 200))));
