import { GrsrKernel } from './grsr-kernel';
import {
  GRSR_DEFAULT_CLASS_WEIGHTS,
  GRSR_RELATION_CLASS_TYPES,
  GrsrRelationClass,
  relationClassOf,
} from './grsr.params';

const W = GRSR_DEFAULT_CLASS_WEIGHTS;

describe('relationClassOf', () => {
  it('xếp đủ 38 loại quan hệ của đồ thị, loại lạ → other', () => {
    const all = Object.values(GRSR_RELATION_CLASS_TYPES).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(38);
    expect(relationClassOf('led_to')).toBe(GrsrRelationClass.CAUSAL);
    expect(relationClassOf('prerequisite_of')).toBe(GrsrRelationClass.PREREQUISITE);
    expect(relationClassOf('khong_ro')).toBe(GrsrRelationClass.OTHER);
  });
});

describe('GrsrKernel', () => {
  // a —led_to— b —resulted_in— c ; cạnh vô hướng, W = 1.
  const chain = [
    { head: 'a', type: 'led_to', tail: 'b' },
    { head: 'b', type: 'resulted_in', tail: 'c' },
  ];

  it('1 bước: γ·Â_ab, Â chuẩn hoá theo bậc có trọng số', () => {
    const k = new GrsrKernel(chain, W, 0.5, 2);
    expect(k.weight('a', 'b')).toBeCloseTo(0.5 / Math.sqrt(2), 10);
    expect(k.row('a').get('b')).toMatchObject({ hops: 1, via: null, relationClass: 'causal' });
  });

  it('2 bước: γ²·Â_ab·Â_bc, ghi thực thể trung gian; đường chéo = 0', () => {
    const k = new GrsrKernel(chain, W, 0.5, 2);
    expect(k.weight('a', 'c')).toBeCloseTo(0.25 * 0.5, 10);
    expect(k.row('a').get('c')).toMatchObject({ hops: 2, via: 'b' });
    expect(k.row('a').has('a')).toBe(false);
    expect(k.weight('c', 'a')).toBeCloseTo(k.weight('a', 'c'), 12);
  });

  it('k = 1 không có ô 2 bước', () => {
    const k = new GrsrKernel(chain, W, 0.5, 1);
    expect(k.weight('a', 'c')).toBe(0);
  });

  it('cạnh song song cộng trọng số, lớp trội = W lớn nhất; bỏ khuyên', () => {
    const k = new GrsrKernel(
      [
        { head: 'a', type: 'occurred_at', tail: 'b' },
        { head: 'b', type: 'led_to', tail: 'a' },
        { head: 'a', type: 'led_to', tail: 'a' },
      ],
      W,
      0.5,
      1,
    );
    // A_ab = 1.2, bậc a = bậc b = 1.2 → Â_ab = 1.
    expect(k.weight('a', 'b')).toBeCloseTo(0.5, 10);
    expect(k.row('b').get('a')?.relationClass).toBe('causal');
  });

  it('lớp có W = 0 bị bỏ khỏi đồ thị', () => {
    const k = new GrsrKernel(chain, { ...W, causal: 0 }, 0.5, 2);
    expect(k.nodeCount).toBe(0);
    expect(k.row('a').size).toBe(0);
  });
});
