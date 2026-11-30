import assert from 'node:assert/strict';
import { test } from 'node:test';

import { eraSlug, linkEras } from './eras-link.ts';

const periods = [
  { id: 'p01_hongbang', name: 'Hồng Bàng', start: '~2879 TCN', end: '258 TCN', entityCount: 11 },
  { id: 'p02_bacthuoc', name: 'Bắc thuộc', start: '207 TCN', end: '938', entityCount: 28 },
  { id: 'p03_ngo_dinh_tienle', name: 'Ngô – Đinh – Tiền Lê', start: '939', end: '1009', entityCount: 20 },
];

test('eraSlug bỏ tiền tố và đổi _ thành -', () => {
  assert.equal(eraSlug('p09_tayson'), 'tayson');
  assert.equal(eraSlug('p03_ngo_dinh_tienle'), 'ngo-dinh-tienle');
});

test('nối theo ảnh khi index bị xáo', () => {
  const eras = linkEras(periods, [
    { _id: 'c3', index: 0, image: 'http://x/static/history/p03_ngo_dinh_tienle.png?v=2' },
    { _id: 'c1', index: 2, image: 'http://x/static/history/p01_hongbang.png?v=2' },
    { _id: 'c2', index: 1, image: 'http://x/static/history/p02_bacthuoc.png' },
  ]);
  assert.deepEqual(eras.map((e) => e.categoryId), ['c1', 'c2', 'c3']);
  assert.equal(eras[0].image, 'http://x/static/history/p01_hongbang.png?v=2');
});

test('rơi về index khi ảnh không chứa id', () => {
  const eras = linkEras(periods, [{ _id: 'cx', index: 1, image: 'http://x/a.png' }]);
  assert.equal(eras[1].categoryId, 'cx');
  assert.equal(eras[1].image, 'http://x/a.png');
});

test('thời kỳ không có chủ đề thì categoryId null, vẫn giữ thứ tự', () => {
  const eras = linkEras(periods, []);
  assert.deepEqual(eras.map((e) => e.id), periods.map((p) => p.id));
  assert.deepEqual(eras.map((e) => e.order), [1, 2, 3]);
  assert.equal(eras[2].categoryId, null);
  assert.equal(eras[2].image, null);
  assert.equal(eras[2].slug, 'ngo-dinh-tienle');
  assert.equal(eras[0].name, 'Hồng Bàng');
});
