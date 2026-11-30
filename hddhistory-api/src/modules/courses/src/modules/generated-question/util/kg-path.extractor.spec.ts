import { candidatePaths, extractKgPaths, factText } from './kg-path.extractor';
import { kgFixture } from '../testing/kg-fixture';

describe('kg-path.extractor', () => {
  const snapshot = kgFixture();

  it('enumerates 1- and 2-hop paths over focus relations only, deduplicated', () => {
    const all = candidatePaths(snapshot, {});
    // preceded×2, participated_in×2, led = 5 one-hop; imposed_on is not a focus relation.
    expect(all.filter(p => p.length === 1)).toHaveLength(5);
    // {1862→1874, 1874→1883} and {1874→1883, Nhà Nguyễn→1883}; reversed pairs collapse.
    expect(all.filter(p => p.length === 2)).toHaveLength(2);
    expect(all.flat().some(r => r.type === 'imposed_on')).toBe(false);
  });

  it('period filter keeps only edges touching an entity of that period', () => {
    const all = candidatePaths(snapshot, { periodId: 'p11_phapthuoc' });
    expect(all.flat().some(r => r.head === 'thd')).toBe(false);
    // Pháp (p11) — tham gia → Chiến dịch Biên giới (sự kiện p12): bị bỏ.
    expect(all.flat().some(r => r.tail === 'bg_1950')).toBe(false);
    expect(all).toHaveLength(5);
  });

  it('anchor filter keeps paths whose first edge touches the anchor', () => {
    const all = candidatePaths(snapshot, { anchorEntityIds: ['thd'] });
    expect(all).toHaveLength(1);
    expect(all[0][0]).toMatchObject({ head: 'thd', type: 'led', tail: 'bd_1288' });
  });

  it('is reproducible for a seed and alternates 1-hop / 2-hop', () => {
    const q = { count: 4, periodId: 'p11_phapthuoc', seed: 7 };
    const a = extractKgPaths(snapshot, q);
    const b = extractKgPaths(snapshot, q);
    expect(a).toEqual(b);
    expect(a.map(p => p.edges.length)).toEqual([1, 2, 1, 2]);
    expect(a.every(p => p.periodId === 'p11_phapthuoc')).toBe(true);
  });

  it('never returns more paths than exist', () => {
    expect(extractKgPaths(snapshot, { count: 50, seed: 1 })).toHaveLength(7);
  });

  it('writes facts as "Head (date) — label → Tail (date)" with sorted entity ids', () => {
    const [path] = extractKgPaths(snapshot, { count: 1, anchorEntityIds: ['thd'], seed: 1 });
    expect(path.facts).toEqual(['Trần Hưng Đạo — lãnh đạo → Trận Bạch Đằng (1288)']);
    expect(path.entityIds).toEqual(['bd_1288', 'thd']);
    const r = snapshot.outgoing.get('hu_1874')![0];
    expect(factText(snapshot, r)).toBe(
      'Hòa ước Giáp Tuất (1874) — diễn ra trước → Hòa ước Quý Mùi (1883)',
    );
  });
});
