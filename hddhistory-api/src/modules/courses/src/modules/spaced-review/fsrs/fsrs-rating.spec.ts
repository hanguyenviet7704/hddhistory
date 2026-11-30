import { Rating } from 'ts-fsrs';

import { ratingFor } from './fsrs-rating';
import { FSRS_EASY_BELOW_MS, FSRS_HARD_ABOVE_MS } from './fsrs.params';

describe('ratingFor', () => {
  it('sai luôn là Again, kể cả trả lời nhanh', () => {
    expect(ratingFor(false)).toBe(Rating.Again);
    expect(ratingFor(false, 500)).toBe(Rating.Again);
  });

  it('đúng mà không có thời gian → Good', () => {
    expect(ratingFor(true)).toBe(Rating.Good);
    expect(ratingFor(true, null)).toBe(Rating.Good);
    expect(ratingFor(true, NaN)).toBe(Rating.Good);
  });

  it('đúng và rất nhanh → Easy, rất chậm → Hard, ở giữa → Good', () => {
    expect(ratingFor(true, FSRS_EASY_BELOW_MS - 1)).toBe(Rating.Easy);
    expect(ratingFor(true, FSRS_EASY_BELOW_MS)).toBe(Rating.Good);
    expect(ratingFor(true, FSRS_HARD_ABOVE_MS)).toBe(Rating.Good);
    expect(ratingFor(true, FSRS_HARD_ABOVE_MS + 1)).toBe(Rating.Hard);
  });
});
