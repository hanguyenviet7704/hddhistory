import {
  findEntityMentions,
  isDenylistedSurfaceForm,
  linkEntities,
  tokenize,
} from './entity-linker';
import { seedSnapshot } from '../testing/coach-test-snapshot';

const snapshot = seedSnapshot();
const ids = (text: string) => linkEntities(text, snapshot).entityIds;

describe('tokenize', () => {
  it('lowercases, NFC-normalises and treats punctuation/dashes as spaces', () => {
    expect(tokenize('Mông-Nguyên (1075–1077), "Huế"!')).toEqual([
      'mông',
      'nguyên',
      '1075',
      '1077',
      'huế',
    ]);
    // Decomposed input (NFD) ends up identical to precomposed.
    expect(tokenize('Trần')).toEqual(tokenize('Trần'));
  });
});

describe('linkEntities — real seed graph', () => {
  it('matches full names, stripped names and aliases', () => {
    expect(ids('Trần Hưng Đạo đánh quân Nguyên thế nào?')).toEqual([
      'tran_hung_dao',
    ]);
    expect(ids('Kể về Trần Quốc Tuấn')).toEqual(['tran_hung_dao']);
    expect(ids('Bác Hồ đọc Tuyên ngôn độc lập ở đâu?')).toEqual([
      'ho_chi_minh',
      'tuyen_ngon_doc_lap',
    ]);
    expect(ids('Vua Hùng có thật không?')).toEqual(['hung_vuong']);
  });

  it('matches multi-word forms typed without accents', () => {
    expect(ids('tran hung dao la ai')).toEqual(['tran_hung_dao']);
    expect(ids('khoi nghia lam son')).toEqual(['khoi_nghia_lam_son']);
  });

  it('does not match a de-accented form against differently-accented text', () => {
    // "to như" is not "Tố Như".
    expect(ids('Thành Cổ Loa to như thế nào?')).toEqual(['thanh_co_loa']);
  });

  it('only matches single-word forms with the right accents', () => {
    expect(ids('Huế có gì?')).toEqual(['hue']);
    expect(ids('hue co gi')).toEqual([]);
    expect(ids('hoa huệ')).toEqual([]);
  });

  it('treats old and new tone placement as the same word', () => {
    expect(ids('Hoà ước Patenôtre')).toEqual(['hoa_uoc_patenotre_1884']);
  });

  it('prefers the longest form and never overlaps', () => {
    expect(ids('Chiến dịch Hồ Chí Minh')).toEqual(['chien_dich_ho_chi_minh']);
    expect(ids('nhà Trần Hưng Đạo')).toEqual(['tran_hung_dao']);
    expect(ids('Kháng chiến chống Tống (1075–1077)')).toEqual([
      'khang_chien_chong_tong_1075_1077',
    ]);
  });

  it('matches on word boundaries only', () => {
    // "huế" is a prefix of "huếch", not a word of it.
    expect(ids('huếch hoác')).toEqual([]);
  });

  it('orders seeds by position and caps them at 3', () => {
    const result = linkEntities(
      'Nhà Lý, Nhà Trần, Nhà Hồ và Nhà Nguyễn khác nhau thế nào?',
      snapshot,
    );
    expect(result.entityIds).toEqual(['nha_ly', 'nha_tran', 'nha_ho']);
    expect(result.mentions.map(m => m.entityId)).toEqual([
      'nha_ly',
      'nha_tran',
      'nha_ho',
      'nha_nguyen',
    ]);
  });

  it('never links the denylisted bare "đổi mới", but keeps its longer forms', () => {
    expect(isDenylistedSurfaceForm('Đổi Mới')).toBe(true);
    expect(ids('Mình muốn đổi mới cách học lịch sử')).toEqual([]);
    expect(ids('Công cuộc Đổi mới bắt đầu ra sao?')).toEqual(['doi_moi_1986']);
  });

  it('keeps de-accented common phrases from linking', () => {
    expect(ids('di hue de tham quan')).toEqual([]);
    expect(ids('viet nam dang trong giai doan kho khan')).toEqual([]);
    expect(ids('trieu dinh nha nguyen')).toEqual(['nha_nguyen']);
    // Typed with accents they still link.
    expect(ids('Đề Thám là ai?')).toEqual(['hoang_hoa_tham']);
    expect(ids('Đàng Trong của chúa Nguyễn')).toEqual(['chua_nguyen']);
  });

  it('keeps de-accented forms added on 2026-10-27 from linking common phrases', () => {
    expect(ids('quan ta chiem thanh roi rut lui')).toEqual([]);
    expect(ids('ve nha minh hoc bai')).toEqual([]);
    expect(ids('gia dinh cua Hai Ba Trung')).toEqual(['hai_ba_trung']);
    expect(ids('my chau nam o dau')).toEqual([]);
    expect(ids('nha Ly dong do o dau')).toEqual(['nha_ly']);
    expect(ids('quan Minh dong quan hon')).toEqual(['nha_minh']);
    // Typed with accents they still link.
    expect(ids('Chiêm Thành ở đâu?')).toEqual(['chiem_thanh']);
    expect(ids('Nhà Minh xâm lược nước ta năm nào?')).toEqual(['nha_minh']);
    expect(ids('Gia Định thời Pháp thuộc')).toEqual(['sai_gon']);
    expect(ids('Mỵ Châu là ai?')).toEqual(['my_chau']);
    expect(ids('Đông Đô thời nhà Hồ')).toEqual(['thang_long', 'nha_ho']);
  });

  it('lets non-entity phrases block shorter entity matches', () => {
    // "miền Nam Việt Nam" must not become "Nam Việt" (Triệu Đà's kingdom).
    expect(ids('Chiến tranh ở miền Nam Việt Nam')).toEqual([]);
    expect(ids('Nam Việt của Triệu Đà')).toEqual(['nam_viet', 'trieu_da']);
    // The city is not the person.
    expect(ids('Thành phố Hồ Chí Minh ở đâu?')).toEqual([]);
    // A longer entity form still wins over the blocker.
    expect(ids('Việt Nam Cộng hòa')).toEqual(['viet_nam_cong_hoa']);
  });

  it('reports mentions with their token span', () => {
    const [mention] = findEntityMentions('Ai là Lê Lợi?', snapshot);
    expect(mention).toEqual({
      entityId: 'le_loi',
      start: 2,
      end: 4,
      text: 'lê lợi',
    });
  });

  it('returns nothing for empty or non-history text', () => {
    expect(ids('')).toEqual([]);
    expect(ids('Hôm nay ăn gì?')).toEqual([]);
  });
});
