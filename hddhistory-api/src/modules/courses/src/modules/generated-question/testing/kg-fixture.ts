import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { buildKgSnapshot } from 'src/modules/knowledge-graph/util/kg-snapshot.builder';

/** Đồ thị nhỏ cho spec: ba hoà ước 1862–1883 (Pháp thuộc) + một trận nhà Trần. */
export function kgFixture(): KgSnapshot {
  const e = (id: string, type: string, name: string, periodId: string, date?: string, aliases: string[] = []) => ({
    id,
    type,
    name,
    periodId,
    date,
    aliases,
  });
  return buildKgSnapshot({
    entities: [
      e('phap', 'organization', 'Thực dân Pháp', 'p11_phapthuoc', undefined, ['Pháp']),
      e('nha_nguyen', 'organization', 'Nhà Nguyễn', 'p10_nguyen', '1802–1945'),
      e('hu_1862', 'event', 'Hòa ước Nhâm Tuất', 'p11_phapthuoc', '1862'),
      e('hu_1874', 'event', 'Hòa ước Giáp Tuất', 'p11_phapthuoc', '1874'),
      e('hu_1883', 'event', 'Hòa ước Quý Mùi', 'p11_phapthuoc', '1883', ['Hòa ước Harmand']),
      e('thd', 'figure', 'Trần Hưng Đạo', 'p06_tran', undefined, ['Hưng Đạo Vương']),
      e('bd_1288', 'event', 'Trận Bạch Đằng', 'p06_tran', '1288'),
      e('bg_1950', 'event', 'Chiến dịch Biên giới', 'p12_hiendai', '1950'),
    ],
    relations: [
      { head: 'hu_1862', type: 'preceded', tail: 'hu_1874' },
      { head: 'hu_1874', type: 'preceded', tail: 'hu_1883' },
      { head: 'nha_nguyen', type: 'participated_in', tail: 'hu_1883' },
      { head: 'phap', type: 'imposed_on', tail: 'nha_nguyen' },
      { head: 'thd', type: 'led', tail: 'bd_1288' },
      // Pháp thuộc p11 nhưng sự kiện ở p12: lọc thời kỳ p11 phải bỏ cạnh này.
      { head: 'phap', type: 'participated_in', tail: 'bg_1950' },
    ],
    periods: [],
    sources: [],
    claims: [],
  });
}
