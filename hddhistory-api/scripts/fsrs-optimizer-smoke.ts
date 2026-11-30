/**
 * Kiểm tra thật đường fsrs-rs (native, ESM) mà jest không nạp được:
 *   npx ts-node -r tsconfig-paths/register scripts/fsrs-optimizer-smoke.ts
 * Mô phỏng 300 keypoint × 6 lần ôn theo FSRS mặc định rồi tối ưu lại.
 */
import { optimizeWeights } from '../src/modules/courses/src/modules/spaced-review/fsrs/fsrs-optimizer';
import { fsrsReview } from '../src/modules/courses/src/modules/spaced-review/fsrs/fsrs-scheduler';
import { FSRS_DEFAULT_WEIGHTS } from '../src/modules/courses/src/modules/spaced-review/fsrs/fsrs.params';

const rows = [];
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

for (let k = 0; k < 300; k += 1) {
  let item: any = {};
  let now = new Date('2026-01-01T00:00:00Z');
  for (let i = 0; i < 6; i += 1) {
    const correct = rand() < 0.9;
    const out = fsrsReview(item, correct ? 3 : 1, now);
    rows.push({ keypointId: `kp${k}`, reviewedAt: now, correct, rating: correct ? 3 : 1 });
    item = out.state;
    now = out.dueAt;
  }
}

const started = Date.now();
optimizeWeights(rows).then(weights => {
  console.log(`rows=${rows.length} ms=${Date.now() - started} n=${weights.length}`);
  console.log('default  ', FSRS_DEFAULT_WEIGHTS.map(w => w.toFixed(2)).join(','));
  console.log('optimized', weights.map(w => w.toFixed(2)).join(','));
});
