import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';

import { COACH_ENGINE, CoachLinkMethod } from './enum/coach.enum';
import { ask, setup, TURN } from './testing/coach-service-fixture';

/**
 * Một lượt hỏi qua service: câu trả lời do kg-service tính (giả ở đây), API
 * lưu đúng kết quả đó và dựng view với tên lấy từ kg-service.
 */
describe('CoachService.ask — gọi kg-service và lưu lượt hỏi', () => {
  it('gửi câu hỏi + thực thể của cuộc trò chuyện, tối đa 3 seed', async () => {
    const s = setup({ conversation: { lastEntityIds: ['tran_hung_dao'], contextEntityIds: ['thang_long'] } });
    await ask(s, '  Ông mất năm nào?  ');
    const [question, conversation, maxSeeds] = s.graph.turn.mock.calls[0];
    expect(question).toBe('Ông mất năm nào?');
    expect(conversation).toMatchObject({ lastEntityIds: ['tran_hung_dao'], contextEntityIds: ['thang_long'] });
    expect(maxSeeds).toBe(3);
  });

  it('lưu nguyên kết quả của kg-service', async () => {
    const s = setup();
    await ask(s, 'Trần Hưng Đạo là ai?');
    const saved = s.turnRepository.createTurn.mock.calls[0][0];
    expect(saved).toMatchObject({
      linkMethod: CoachLinkMethod.MATCH,
      seedEntityIds: ['tran_hung_dao'],
      facts: TURN.outcome.facts,
      citedFacts: [1],
      answer: TURN.outcome.answer,
      status: TURN.outcome.status,
      followUpEntityIds: TURN.outcome.followUpEntityIds,
      suggestions: TURN.outcome.suggestions,
      validationErrors: [],
      model: COACH_ENGINE,
    });
    expect(s.conversationRepository.recordTurn).toHaveBeenCalledWith(expect.anything(), ['tran_hung_dao']);
  });

  it('view: dữ kiện được dẫn đánh số lại, tên nguồn và thực thể từ kg-service', async () => {
    const s = setup();
    const view = await ask(s, 'Trần Hưng Đạo là ai?');
    expect(view.facts).toEqual([{ n: 1, text: TURN.outcome.facts[0].text, sources: ['Nguồn s_dvsktt'] }]);
    expect(view.entities.map(e => e.name)).toEqual(['Trần Hưng Đạo']);
    expect(view.followUps.map(e => e.id)).toEqual(['ly_thai_to']); // id không có thật bị bỏ
    const refs = s.graph.refs.mock.calls.at(-1)[0];
    expect(refs.sourceIds).toEqual(['s_dvsktt']); // chỉ nguồn của dữ kiện được dẫn
  });

  it('kg-service không dùng được → 503, không lưu gì', async () => {
    const s = setup();
    s.graph.turn.mockRejectedValueOnce(new ServiceUnavailableException('x'));
    await expect(ask(s, 'Trần Hưng Đạo là ai?')).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
    expect(s.turnRepository.createTurn).not.toHaveBeenCalled();
  });

  it('tra tên lỗi sau khi đã lưu → vẫn trả view (thiếu tên), không mất lượt hỏi', async () => {
    const s = setup();
    s.graph.refs.mockRejectedValueOnce(new Error('down'));
    const view = await ask(s, 'Trần Hưng Đạo là ai?');
    expect(view.answer).toBe(TURN.outcome.answer);
    expect(view.entities).toEqual([]);
    expect(view.facts[0].sources).toEqual(['s_dvsktt']);
  });
});
