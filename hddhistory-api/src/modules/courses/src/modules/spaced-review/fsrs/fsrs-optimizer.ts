import { Rating } from 'ts-fsrs';

import { dayMs } from '../spaced-review.clock';

export interface IOptimizerLogRow {
  keypointId: string;
  reviewedAt: Date;
  rating?: number | null;
  correct: boolean;
}

export interface ITrainingReview {
  rating: number;
  deltaT: number;
}

/** Hàm tối ưu: chuỗi mẫu → trọng số. Tiêm được để test không cần native. */
export type ComputeWeights = (items: ITrainingReview[][]) => Promise<number[]>;

/**
 * Log → mẫu huấn luyện fsrs-rs. Mỗi keypoint là một chuỗi ôn; mở đầu bằng
 * một lần "học" (Good, deltaT 0) vì keypoint chỉ vào lịch khi người học đã
 * qua nó. Mỗi lần ôn sinh một mẫu = tiền tố lịch sử kết thúc ở lần đó (cách
 * fsrs-rs mong đợi). deltaT tính theo ngày nguyên; lần ôn đầu coi là 1 ngày
 * (lịch Leitner hẹn lần đầu sau 1 ngày).
 */
export const buildTrainingItems = (
  rows: IOptimizerLogRow[],
): ITrainingReview[][] => {
  const byKeypoint = new Map<string, IOptimizerLogRow[]>();
  for (const row of rows) {
    const list = byKeypoint.get(row.keypointId) ?? [];
    list.push(row);
    byKeypoint.set(row.keypointId, list);
  }

  const items: ITrainingReview[][] = [];
  for (const history of byKeypoint.values()) {
    history.sort((a, b) => +new Date(a.reviewedAt) - +new Date(b.reviewedAt));
    const reviews: ITrainingReview[] = [{ rating: Rating.Good, deltaT: 0 }];
    let previous: Date | null = null;
    for (const row of history) {
      const at = new Date(row.reviewedAt);
      const deltaT = previous
        ? Math.max(0, Math.round((at.getTime() - previous.getTime()) / dayMs()))
        : 1;
      const rating = row.rating ?? (row.correct ? Rating.Good : Rating.Again);
      reviews.push({ rating, deltaT });
      previous = at;
      if (deltaT > 0) items.push([...reviews]);
    }
  }

  return items;
};

/**
 * `@open-spaced-repetition/binding` (fsrs-rs, native) là gói ESM-only; API
 * biên dịch ra CommonJS và chạy Node 18, nên phải `import()` thật — TS sẽ
 * đổi `import()` thành `require()`, vì vậy đi qua `new Function`. Nạp lười:
 * gói hỏng chỉ làm job tối ưu lỗi, không chặn API khởi động.
 */
const importEsm = new Function('m', 'return import(m)') as (
  m: string,
) => Promise<any>;

export const fsrsRsCompute: ComputeWeights = async items => {
  const binding = await importEsm('@open-spaced-repetition/binding');
  const trainSet = items.map(
    reviews =>
      new binding.FSRSBindingItem(
        reviews.map(r => new binding.FSRSBindingReview(r.rating, r.deltaT)),
      ),
  );

  return binding.computeParameters(trainSet, {
    modelVersion: 'FSRS-6',
    enableShortTerm: false,
  });
};

/** Trọng số FSRS-6 (21 số, khớp ts-fsrs 5) tối ưu từ log của một người. */
export const optimizeWeights = (
  rows: IOptimizerLogRow[],
  compute: ComputeWeights = fsrsRsCompute,
): Promise<number[]> => compute(buildTrainingItems(rows));
