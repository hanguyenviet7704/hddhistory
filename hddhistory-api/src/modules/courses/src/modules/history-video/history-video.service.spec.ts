import { pickQuizQuestions } from './history-video.service';

describe('pickQuizQuestions', () => {
  const q = (id: string) => ({ id }) as any;

  it('takes one question per keypoint, in chapter order, before a second', () => {
    const byKeypoint = new Map([
      ['k1', [q('a1'), q('a2')]],
      ['k2', [q('b1')]],
      ['k3', [q('c1'), q('c2')]],
    ]);
    const picked = pickQuizQuestions(['k1', 'k2', 'k3'], byKeypoint, 5);

    expect(picked.map(p => p.keypointId)).toEqual(['k1', 'k2', 'k3', 'k1', 'k3']);
  });

  it('stops at the cap and skips keypoints without approved questions', () => {
    const byKeypoint = new Map([['k2', [q('b1'), q('b2'), q('b3')]]]);

    expect(pickQuizQuestions(['k1', 'k2'], byKeypoint, 2)).toHaveLength(2);
    expect(pickQuizQuestions(['k1'], byKeypoint, 5)).toEqual([]);
  });
});
