import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formatSecond, noteContentFromText, notePlainText } from './video-notes.ts';

test('notePlainText reads Quill delta and legacy text', () => {
  assert.equal(notePlainText('[{"insert":"Ngô Quyền\\n"}]'), 'Ngô Quyền');
  assert.equal(notePlainText('chữ cũ\n\n'), 'chữ cũ');
  assert.equal(notePlainText(''), '');
});

test('noteContentFromText round-trips', () => {
  assert.equal(notePlainText(noteContentFromText('a\nb')), 'a\nb');
});

test('formatSecond', () => {
  assert.equal(formatSecond(75), '1:15');
  assert.equal(formatSecond(3725), '1:02:05');
  assert.equal(formatSecond(-3), '0:00');
});
