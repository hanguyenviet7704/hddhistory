import * as fs from 'fs';
import * as path from 'path';

import {
  entityTypeLabel,
  KG_RELATION_LABELS,
  relationLabel,
} from './kg-relation-labels';
import { buildKgSnapshot } from './kg-snapshot.builder';
import { KgSnapshotRows } from '../interface/kg-snapshot.interface';

function rows(over: Partial<KgSnapshotRows> = {}): KgSnapshotRows {
  return {
    entities: [
      {
        id: 'tran_hung_dao',
        type: 'figure',
        name: 'Trần Hưng Đạo (Trần Quốc Tuấn)',
        description: 'Quốc công tiết chế.',
        note: null,
        date: null,
        aliases: ['Đức Thánh Trần', ' ', 'Đức Thánh Trần', 'Hưng Đạo Vương'],
        periodId: 'p06_tran',
        sourceIds: ['s_dvsktt'],
      },
      {
        id: 'bach_dang_1288',
        type: 'event',
        name: 'Trận Bạch Đằng (1288)',
        description: 'Trận thuỷ chiến.',
        date: '1288',
        aliases: null,
        periodId: null,
        sourceIds: null,
      },
      {
        id: 'nha_tran',
        type: 'organization',
        name: 'Nhà Trần',
        sourceIds: [],
      },
      // Loại lạ và dòng thiếu tên — cả hai bị bỏ.
      { id: 'mystery', type: 'artifact', name: 'Trống đồng' },
      { id: 'nameless', type: 'place', name: '  ' },
    ],
    relations: [
      {
        head: 'tran_hung_dao',
        type: 'led',
        tail: 'bach_dang_1288',
        note: '',
        sourceIds: ['s_dvsktt', 's_dvsktt'],
      },
      {
        head: 'tran_hung_dao',
        type: 'served',
        tail: 'nha_tran',
        sourceIds: null,
      },
      // Trùng khoá (head, type, tail) — giữ bản đầu.
      { head: 'tran_hung_dao', type: 'led', tail: 'bach_dang_1288' },
      // Một đầu không có trong bản chụp.
      { head: 'mystery', type: 'part_of', tail: 'nha_tran' },
    ],
    periods: [
      { id: 'p06_tran', name: 'Nhà Trần', start: '1225', end: '1400' },
      { id: 'p_blank', name: null, start: null, end: null },
    ],
    sources: [
      { id: 's_dvsktt', title: 'Đại Việt sử ký toàn thư', note: null },
      { id: 's_khamdinh', title: 'Khâm định Việt sử', note: 'Quốc sử quán' },
    ],
    claims: [
      {
        id: 'c_tran',
        topicEntityId: 'tran_hung_dao',
        description: 'Các nguồn chưa thống nhất.',
        positions: [
          { sourceId: 's_dvsktt', text: 'Thuyết A.' },
          { sourceId: null, text: 'Không nguồn.' },
          { sourceId: 's_khamdinh', text: 'Thuyết B.' },
        ],
      },
      // Chủ đề không có trong bản chụp.
      {
        id: 'c_orphan',
        topicEntityId: 'mystery',
        description: 'Bị bỏ.',
        positions: [],
      },
    ],
    ...over,
  };
}

describe('buildKgSnapshot', () => {
  it('keeps only the four known entity types with an id and a name', () => {
    const snapshot = buildKgSnapshot(rows());

    expect([...snapshot.entities.keys()]).toEqual([
      'tran_hung_dao',
      'bach_dang_1288',
      'nha_tran',
    ]);
  });

  it('normalises nullable fields: lists are always arrays, blanks drop', () => {
    const snapshot = buildKgSnapshot(rows());
    const thd = snapshot.entities.get('tran_hung_dao')!;
    const bachDang = snapshot.entities.get('bach_dang_1288')!;

    expect(thd.aliases).toEqual(['Đức Thánh Trần', 'Hưng Đạo Vương']);
    expect(thd.periodId).toBe('p06_tran');
    expect(thd.note).toBeUndefined();
    expect(thd.date).toBeUndefined();
    expect(bachDang.aliases).toEqual([]);
    expect(bachDang.sourceIds).toEqual([]);
    expect(bachDang.periodId).toBeUndefined();
    expect(bachDang.date).toBe('1288');
  });

  it('indexes relations both ways, dropping duplicates and dangling ends', () => {
    const snapshot = buildKgSnapshot(rows());

    const out = snapshot.outgoing.get('tran_hung_dao')!;
    expect(out.map(r => `${r.type}>${r.tail}`)).toEqual([
      'led>bach_dang_1288',
      'served>nha_tran',
    ]);
    expect(out[0].sourceIds).toEqual(['s_dvsktt']);
    expect(out[0].note).toBeUndefined();
    expect(out[1].sourceIds).toEqual([]);

    expect(snapshot.incoming.get('bach_dang_1288')).toEqual([out[0]]);
    expect(snapshot.incoming.get('nha_tran')).toEqual([out[1]]);
    // The relation from the dropped entity is gone from both sides.
    expect(snapshot.outgoing.has('mystery')).toBe(false);
  });

  it('gives every known entity an entry in all three indexes', () => {
    const snapshot = buildKgSnapshot(rows());

    for (const id of snapshot.entities.keys()) {
      expect(snapshot.outgoing.get(id)).toBeDefined();
      expect(snapshot.incoming.get(id)).toBeDefined();
      expect(snapshot.claimsByEntity.get(id)).toBeDefined();
    }
    expect(snapshot.outgoing.get('bach_dang_1288')).toEqual([]);
  });

  it('attaches claims to their topic, keeping position order', () => {
    const snapshot = buildKgSnapshot(rows());

    const claims = snapshot.claimsByEntity.get('tran_hung_dao')!;
    expect(claims).toHaveLength(1);
    expect(claims[0].positions).toEqual([
      { sourceId: 's_dvsktt', text: 'Thuyết A.' },
      { sourceId: 's_khamdinh', text: 'Thuyết B.' },
    ]);
    expect(
      [...snapshot.claimsByEntity.values()].flat().map(c => c.id),
    ).toEqual(['c_tran']);
  });

  it('fills period and source defaults instead of dropping them', () => {
    const snapshot = buildKgSnapshot(rows());

    expect(snapshot.periods.get('p06_tran')).toEqual({
      id: 'p06_tran',
      name: 'Nhà Trần',
      start: '1225',
      end: '1400',
    });
    expect(snapshot.periods.get('p_blank')).toEqual({
      id: 'p_blank',
      name: 'p_blank',
      start: '',
      end: '',
    });
    expect(snapshot.sources.get('s_dvsktt')).toEqual({
      id: 's_dvsktt',
      title: 'Đại Việt sử ký toàn thư',
    });
    expect(snapshot.sources.get('s_khamdinh')?.note).toBe('Quốc sử quán');
  });

  it('is frozen, since one instance is shared by every request', () => {
    const snapshot = buildKgSnapshot(rows());
    const entity = snapshot.entities.get('tran_hung_dao')!;

    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(entity)).toBe(true);
    expect(Object.isFrozen(entity.aliases)).toBe(true);
    expect(Object.isFrozen(snapshot.outgoing.get('tran_hung_dao'))).toBe(true);
  });

  it('stamps loadedAt with the time it was given', () => {
    const at = new Date('2026-09-30T10:00:00.000Z');
    expect(buildKgSnapshot(rows(), at).loadedAt).toBe(at);
  });

  it('builds an empty snapshot from an empty graph', () => {
    const snapshot = buildKgSnapshot({
      entities: [],
      relations: [],
      periods: [],
      sources: [],
      claims: [],
    });

    expect(snapshot.entities.size).toBe(0);
    expect(snapshot.outgoing.size).toBe(0);
  });
});

describe('kg-relation-labels', () => {
  const seed = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '..', 'data', 'vn_history_seed.json'),
      'utf-8',
    ),
  ) as { relations: Array<{ relation: string }> };

  it('labels every relation type the seed uses', () => {
    const used = [...new Set(seed.relations.map(r => r.relation))].sort();
    const missing = used.filter(
      type => !Object.prototype.hasOwnProperty.call(KG_RELATION_LABELS, type),
    );

    expect(missing).toEqual([]);
    expect(Object.keys(KG_RELATION_LABELS)).toHaveLength(39);
  });

  it('uses the app wording and falls back to a readable form', () => {
    expect(relationLabel('led')).toBe('lãnh đạo');
    expect(relationLabel('considered_ancestor_of')).toBe(
      'được coi là tổ tiên của',
    );
    expect(relationLabel('sailed_past')).toBe('sailed past');
    // Not tripped up by Object.prototype keys.
    expect(relationLabel('constructor')).toBe('constructor');
  });

  it('labels entity types like the app, unknown as "Khác"', () => {
    expect(entityTypeLabel('figure')).toBe('Nhân vật');
    expect(entityTypeLabel('organization')).toBe('Triều đại / tổ chức');
    expect(entityTypeLabel('artifact')).toBe('Khác');
  });
});
