import { linkEntities } from './entity-linker';
import {
  openingEntityIds,
  suggestionsForContext,
  suggestionsForEntities,
  suggestionsForEntity,
} from './suggestions';
import { seedSnapshot } from '../testing/coach-test-snapshot';

const snapshot = seedSnapshot();

describe('suggestions — real seed graph', () => {
  it('asks per entity type', () => {
    expect(suggestionsForEntity('tran_hung_dao', snapshot)).toEqual([
      'Trần Hưng Đạo là ai?',
      'Trần Hưng Đạo có vai trò gì trong Ba lần kháng chiến chống Mông-Nguyên?',
    ]);
    expect(suggestionsForEntity('khoi_nghia_lam_son', snapshot)).toEqual([
      'Khởi nghĩa Lam Sơn diễn ra thế nào?',
      'Ai lãnh đạo Khởi nghĩa Lam Sơn?',
    ]);
    expect(suggestionsForEntity('nha_tran', snapshot)).toEqual([
      'Nhà Trần được thành lập ra sao?',
    ]);
    expect(suggestionsForEntity('song_bach_dang', snapshot)).toEqual([
      'Sông Bạch Đằng gắn với những sự kiện nào?',
    ]);
    expect(suggestionsForEntity('khong_co', snapshot)).toEqual([]);
  });

  it('only asks "Ai lãnh đạo" when the graph has a leader', () => {
    const questions = suggestionsForEntity('nan_doi_1945', snapshot);
    expect(questions[0]).toBe('Nạn đói năm Ất Dậu diễn ra thế nào?');
    const hasLeader = (snapshot.incoming.get('nan_doi_1945') ?? []).some(
      r => r.type === 'led',
    );
    expect(questions.some(q => q.startsWith('Ai lãnh đạo'))).toBe(hasLeader);
  });

  it('round-robins across entities, max 3, no duplicates', () => {
    expect(
      suggestionsForEntities(
        ['tran_hung_dao', 'nha_tran', 'tran_bach_dang_1288', 'nha_ly'],
        snapshot,
      ),
    ).toEqual([
      'Trần Hưng Đạo là ai?',
      'Nhà Trần được thành lập ra sao?',
      'Trận Bạch Đằng năm 1288 diễn ra thế nào?',
    ]);
    expect(suggestionsForEntities(['tran_hung_dao', 'tran_hung_dao'], snapshot)).toHaveLength(2);
  });

  it('names a denylisted entity by an alias that still links', () => {
    const [question] = suggestionsForEntity('doi_moi_1986', snapshot);
    expect(question).toBe('Công cuộc Đổi mới diễn ra thế nào?');
    expect(linkEntities(question, snapshot).entityIds).toEqual(['doi_moi_1986']);
  });

  it('every suggestion links back to its entity when tapped', () => {
    for (const id of snapshot.entities.keys()) {
      for (const question of suggestionsForEntity(id, snapshot)) {
        expect(linkEntities(question, snapshot, 5).entityIds).toContain(id);
      }
    }
  });

  it('opens a free conversation with the top figure, organization and event', () => {
    const ids = openingEntityIds(snapshot);
    expect(ids.map(id => snapshot.entities.get(id)!.type)).toEqual([
      'figure',
      'organization',
      'event',
    ]);
    expect(suggestionsForContext([], snapshot)).toEqual(
      suggestionsForEntities(ids, snapshot),
    );
    expect(suggestionsForContext([], snapshot)).toHaveLength(3);
  });

  it('fills an entity context up to 3 with its best neighbours', () => {
    expect(suggestionsForContext(['tran_hung_dao'], snapshot)).toEqual([
      'Trần Hưng Đạo là ai?',
      'Trần Hưng Đạo có vai trò gì trong Ba lần kháng chiến chống Mông-Nguyên?',
      'Ba lần kháng chiến chống Mông-Nguyên diễn ra thế nào?',
    ]);
  });

  it('falls back to free suggestions when the context ids are unknown', () => {
    expect(suggestionsForContext(['khong_co'], snapshot)).toEqual(
      suggestionsForContext([], snapshot),
    );
  });
});
