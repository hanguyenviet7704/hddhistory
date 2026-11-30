import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

import { buildFacts, claimText, profileText } from './fact-builder';
import { seedSnapshot } from '../testing/coach-test-snapshot';

const snapshot = seedSnapshot();

describe('buildFacts — real seed graph', () => {
  it('starts with the seed profile in the documented format', () => {
    const [first] = buildFacts(['tran_hung_dao'], snapshot);

    expect(first.n).toBe(1);
    expect(first.text).toBe(
      'Trần Hưng Đạo (Trần Quốc Tuấn) — nhân vật; thời kỳ Nhà Trần (1225 – 1400); ' +
        'sinh khoảng năm 1228, mất năm 1300: ' +
        'Tổng chỉ huy quân đội Đại Việt trong 2 lần kháng chiến chống Mông-Nguyên (1285, 1288).',
    );
    expect(first.sourceIds).toEqual(['s_dvsktt']);
    // The seed plus everything the linker finds in the text ("Nhà Trần").
    expect(first.entityIds).toEqual(['tran_hung_dao', 'nha_tran']);
  });

  it('puts the date of dated entities after the period', () => {
    const [first] = buildFacts(['tuyen_ngon_doc_lap'], snapshot);
    expect(first.text).toMatch(
      /^Tuyên ngôn độc lập — sự kiện; thời kỳ Pháp thuộc \(1858 – 1945\); 1945-09-02: /,
    );
  });

  it('follows the priority order: profiles, 1-hop relations, claims, neighbours, 2-hop', () => {
    const facts = buildFacts(['hung_vuong'], snapshot);
    const texts = facts.map(f => f.text);

    expect(texts[0]).toMatch(/^Hùng Vương — nhân vật/);
    expect(texts.slice(1, 6)).toEqual([
      'Hùng Vương trị vì Nước Văn Lang',
      'Hùng Vương lãnh đạo Hùng Vương lập nước Văn Lang',
      'Lạc Long Quân được coi là tổ tiên của Hùng Vương',
      'Âu Cơ được coi là tổ tiên của Hùng Vương',
      'Đền Hùng thờ Hùng Vương',
    ]);
    expect(texts[6]).toMatch(/^Các nguồn chưa thống nhất: /);
    expect(texts[7]).toMatch(/^Nước Văn Lang: /);
    // 2-hop relations come last.
    expect(texts).toContain('Kinh Dương Vương được coi là tổ tiên của Lạc Long Quân');
    expect(texts.indexOf('Kinh Dương Vương được coi là tổ tiên của Lạc Long Quân')).toBeGreaterThan(
      texts.indexOf('Âu Cơ: Thủy tổ theo truyền thuyết, phối ngẫu Lạc Long Quân.'),
    );
    expect(facts.map(f => f.n)).toEqual(facts.map((_, i) => i + 1));
  });

  it('writes claims with every position and its source', () => {
    const claim = snapshot.claimsByEntity.get('hung_vuong')![0];
    const text = claimText(claim, snapshot);

    expect(text).toMatch(/^Các nguồn chưa thống nhất: Tính lịch sử/);
    expect(text).toContain('Đại Việt sử ký toàn thư: 18 đời Hùng Vương nối nhau trị vì nước Văn Lang; ');
    expect(text).not.toContain('.;');
    expect(text.endsWith('.')).toBe(true);

    const fact = buildFacts(['hung_vuong'], snapshot).find(f => f.text === text)!;
    expect(fact.sourceIds).toEqual(['s_dvsktt', 's_lsvn_vsh']);
  });

  it('never repeats a relation shared by two seeds', () => {
    const facts = buildFacts(['ho_chi_minh', 'tuyen_ngon_doc_lap'], snapshot);
    const texts = facts.map(f => f.text);

    expect(texts.filter(t => t === 'Hồ Chí Minh tham gia Tuyên ngôn độc lập')).toHaveLength(1);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('interleaves 1-hop relations between seeds', () => {
    const facts = buildFacts(['tran_hung_dao', 'le_loi'], snapshot);
    // Two profiles, then the first relation of each seed.
    expect(facts[2].entityIds).toContain('tran_hung_dao');
    expect(facts[3].entityIds).toContain('le_loi');
  });

  it('respects maxFacts but always keeps room for claims', () => {
    const facts = buildFacts(['hung_vuong'], snapshot, { maxFacts: 3 });
    expect(facts).toHaveLength(3);
    expect(facts[0].text).toMatch(/^Hùng Vương — /);
    expect(facts[2].text).toMatch(/^Các nguồn chưa thống nhất: /);
  });

  it('ignores unknown seeds and returns nothing without seeds', () => {
    expect(buildFacts(['khong_co'], snapshot)).toEqual([]);
    expect(buildFacts([], snapshot)).toEqual([]);
  });

  it('includes linked mentions from free text in entityIds', () => {
    const facts = buildFacts(['tuyen_ngon_doc_lap'], snapshot);
    // The profile description names Hồ Chí Minh.
    expect(facts[0].entityIds).toEqual(['tuyen_ngon_doc_lap', 'ho_chi_minh']);
  });
});

describe('profileText — missing parts', () => {
  const small = buildKgSnapshot({
    entities: [
      { id: 'a', type: 'place', name: 'Nơi A' },
      { id: 'b', type: 'organization', name: 'Tổ chức B', description: 'Mô tả.', note: 'Ghi chú.' },
    ],
    relations: [],
    periods: [],
    sources: [],
    claims: [],
  });

  it('drops the period, date and body when absent', () => {
    expect(profileText(small.entities.get('a')!, small)).toBe('Nơi A — địa danh');
    expect(profileText(small.entities.get('b')!, small)).toBe(
      'Tổ chức B — triều đại / tổ chức: Mô tả. Ghi chú.',
    );
  });
});
