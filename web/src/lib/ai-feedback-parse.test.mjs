import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isStreamError, splitFeedback, ssePayloads } from './ai-feedback-parse.ts';

test('ssePayloads joins data lines and sees DONE', () => {
  assert.deepEqual(ssePayloads('data: Xin\ndata:  chào\n\ndata: [DONE]\n'), {
    text: 'Xin chào',
    done: true,
  });
  assert.equal(ssePayloads('data: data: [DONE]').done, true);
});

test('splitFeedback reads 🟢 / 🔵 sections', () => {
  const r = splitFeedback('🟢 **Điểm tốt** - Nêu đúng năm - Rõ ý 🔵 **Cải thiện** - Thêm tên tướng');
  assert.deepEqual(r.good, ['Nêu đúng năm', 'Rõ ý']);
  assert.deepEqual(r.improve, ['Thêm tên tướng']);
});

test('isStreamError', () => {
  assert.equal(isStreamError('[Error: Error code: 429]'), true);
  assert.equal(isStreamError('🟢 tốt'), false);
});
