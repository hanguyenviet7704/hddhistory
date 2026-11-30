import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  branchOptions,
  desireOptions,
  problemOptions,
  seedFor,
} from './onboarding.ts';

const pkg = (code, branchCode, order) => ({ code, branchCode, order });
const taxonomy = {
  branches: [
    { code: 'b', order: 2 },
    { code: 'a', order: 1 },
    { code: 'hidden', order: 3, isSelectable: false },
  ],
  packages: [
    ...Array.from({ length: 6 }, (_, i) => pkg(`a${i}`, 'a', i)),
    ...Array.from({ length: 6 }, (_, i) => pkg(`b${i}`, 'b', i)),
    pkg('c0', 'c', 0),
  ],
};

test('branchOptions dùng taxonomy, bỏ nhánh không chọn được, xếp theo order', () => {
  assert.deepEqual(
    branchOptions(taxonomy, null).map((b) => b.code),
    ['a', 'b'],
  );
});

test('branchOptions lùi về paths.items của config khi taxonomy trống', () => {
  const config = {
    paths: {
      items: [
        { key: 'wars', label: { vi: 'Chiến tranh' }, order: 2 },
        { key: 'dynasties', label: { vi: 'Các triều đại' }, order: 1 },
      ],
    },
  };
  assert.deepEqual(branchOptions({ branches: [], packages: [] }, config), [
    { code: 'dynasties', label: 'Các triều đại' },
    { code: 'wars', label: 'Chiến tranh' },
  ]);
});

test('problemOptions: một nhánh lấy hết, hai nhánh xoay vòng tối đa 10', () => {
  assert.equal(problemOptions(taxonomy, ['a']).length, 6);
  const two = problemOptions(taxonomy, ['b', 'a']).map((p) => p.code);
  assert.equal(two.length, 10);
  assert.deepEqual(two.slice(0, 4), ['b0', 'a0', 'b1', 'a1']);
  assert.deepEqual(problemOptions(taxonomy, []), []);
});

test('desireOptions theo số gói đã chọn', () => {
  assert.equal(desireOptions(taxonomy, ['a2']).length, 6);
  const two = desireOptions(taxonomy, ['a0', 'b0']);
  assert.equal(two.length, 4);
  assert.equal(new Set(two.map((p) => p.code)).size, 4);
  assert.deepEqual(desireOptions(taxonomy, ['a0', 'b0']), two);
  assert.deepEqual(
    desireOptions(taxonomy, ['a0', 'b0', 'c0']).map((p) => p.code),
    ['a0', 'b0', 'c0'],
  );
});

test('seedFor không phụ thuộc thứ tự', () => {
  assert.equal(seedFor(['x', 'y']), seedFor(['y', 'x']));
});
