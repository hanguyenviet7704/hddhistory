import { COACH_NO_SEED_ANSWER, COACH_OUT_OF_SCOPE_ANSWER } from './answer/fallback-answer';
import { COACH_ENGINE, CoachLinkMethod, CoachTurnStatus } from './enum/coach.enum';
import { ask, setup } from './testing/coach-service-fixture';

/** Một lượt hỏi đầu–cuối qua service, trên đồ thị thật, không LLM. */
describe('CoachService.ask — rule-based answering', () => {
  it('answers from the graph with [n] markers matching the cited facts', async () => {
    const s = setup();
    const view = await ask(s, 'Ai là vua đầu tiên của nhà Trần?');

    expect(view.status).toBe(CoachTurnStatus.ANSWERED);
    expect(view.answer).toContain('Trần Thái Tông');
    expect(view.answer).toMatch(/\[1\]/);
    const markers = new Set((view.answer.match(/\[(\d+)\]/g) ?? []).map(m => Number(m.slice(1, -1))));
    expect(view.facts.map(f => f.n)).toEqual([...markers].sort((a, b) => a - b));
    expect(view.followUps.length).toBeGreaterThan(0);
    expect(view.suggestions.length).toBeGreaterThan(0);

    const saved = s.turnRepository.createTurn.mock.calls[0][0];
    expect(saved.linkMethod).toBe(CoachLinkMethod.MATCH);
    expect(saved.model).toBe(COACH_ENGINE);
    expect(saved.validationErrors).toEqual([]);
    expect(saved.inputTokens).toBeUndefined();
  });

  it('every cited fact is a stored fact (verbatim text)', async () => {
    const s = setup();
    await ask(s, 'Trận Bạch Đằng năm 938 diễn ra như thế nào và ai chỉ huy?');
    const saved = s.turnRepository.createTurn.mock.calls[0][0];
    const stored = new Set(saved.facts.map((f: { n: number }) => f.n));
    expect(saved.citedFacts.length).toBeGreaterThan(0);
    for (const n of saved.citedFacts) expect(stored.has(n)).toBe(true);
  });

  it('foreign proper name → out_of_scope with suggestions', async () => {
    const s = setup();
    const view = await ask(s, 'Trận Waterloo diễn ra năm nào?');
    expect(view.status).toBe(CoachTurnStatus.OUT_OF_SCOPE);
    expect(view.answer).toBe(COACH_OUT_OF_SCOPE_ANSWER);
    expect(view.facts).toEqual([]);
  });

  it('non-history chatter → out_of_scope', async () => {
    const view = await ask(setup(), 'Hôm nay thời tiết thế nào?');
    expect(view.status).toBe(CoachTurnStatus.OUT_OF_SCOPE);
  });

  it('history question with nothing in the graph → no_data with opening suggestions', async () => {
    const s = setup();
    const view = await ask(s, 'Vua nào có nhiều vợ nhất?');
    expect(view.status).toBe(CoachTurnStatus.NO_DATA);
    expect(view.answer).toBe(COACH_NO_SEED_ANSWER);
    expect(view.followUps.length).toBeGreaterThan(0);
  });

  it('follow-up without a name carries the last entities', async () => {
    const s = setup({ conversation: { lastEntityIds: ['tran_hung_dao'] } });
    const view = await ask(s, 'Ông mất năm nào?');
    const saved = s.turnRepository.createTurn.mock.calls[0][0];
    expect(saved.linkMethod).toBe(CoachLinkMethod.CARRY);
    expect(view.status).toBe(CoachTurnStatus.ANSWERED);
    expect(view.answer).toContain('1300');
  });

  it('date in the question links the event of that day', async () => {
    const view = await ask(setup(), 'Ngày 30 tháng 4 năm 1975 có sự kiện gì?');
    expect(view.status).toBe(CoachTurnStatus.ANSWERED);
    expect(view.entities.map(e => e.id)).toContain('giai_phong_mien_nam_1975');
  });
});
