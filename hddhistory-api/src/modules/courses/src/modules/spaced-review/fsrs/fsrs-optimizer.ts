import { Rating } from 'ts-fsrs';

import { dayMs } from '../spaced-review.clock';

export interface IOptimizerLogRow {
  questionKey?: string | null;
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
 * Log → mẫu huấn luyện fsrs-rs. Mỗi câu hỏi là một chuỗi ôn. Câu vào lịch ở
 * lần trả lời đầu tiên, và lần đó được ghi log như lần ôn đầu (Good/Again),
 * nên chuỗi mở đầu bằng chính dòng log đầu tiên với deltaT 0 — không thêm lần
 * "học" giả. Mỗi lần ôn sau đó có deltaT > 0 sinh một mẫu = tiền tố
 * lịch sử kết thúc ở lần đó (cách fsrs-rs mong đợi). deltaT tính theo ngày
 * nguyên. Dòng không có `questionKey` (log cũ theo keypoint) bị bỏ qua.
 */
export const buildTrainingItems = (
  rows: IOptimizerLogRow[],
): ITrainingReview[][] => {
  const byQuestion = new Map<string, IOptimizerLogRow[]>();
  for (const row of rows) {
    if (!row.questionKey) continue;
    const list = byQuestion.get(row.questionKey) ?? [];
    list.push(row);
    byQuestion.set(row.questionKey, list);
  }

  const items: ITrainingReview[][] = [];
  for (const history of byQuestion.values()) {
    history.sort((a, b) => +new Date(a.reviewedAt) - +new Date(b.reviewedAt));
    const reviews: ITrainingReview[] = [];
    let previous: Date | null = null;
    for (const row of history) {
      const at = new Date(row.reviewedAt);
      const deltaT = previous
        ? Math.max(0, Math.round((at.getTime() - previous.getTime()) / dayMs()))
        : 0;
      const rating = row.rating ?? (row.correct ? Rating.Good : Rating.Again);
      reviews.push({ rating, deltaT });
      previous = at;
      if (reviews.length > 1 && deltaT > 0) items.push([...reviews]);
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
