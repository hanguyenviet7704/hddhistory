import { HttpStatus } from '@nestjs/common';
import { Types } from 'mongoose';

import { ask, setup, USER } from './testing/coach-service-fixture';

describe('CoachService.createConversation', () => {
  it('opens an entity conversation titled without the parenthetical', async () => {
    const s = setup();
    const view = await s.service.createConversation(USER, {
      entityId: 'tran_hung_dao',
    });

    expect(view.context.kind).toBe('entity');
    expect(view.context.title).toBe('Trần Hưng Đạo');
    expect(view.context.entities.map(e => e.id)).toEqual(['tran_hung_dao']);
    expect(view.suggestions.length).toBeGreaterThan(0);
    expect(view.turns).toEqual([]);
  });

  it('opens a keypoint conversation keeping only entities that exist', async () => {
    const s = setup();
    const view = await s.service.createConversation(USER, {
      keypointId: new Types.ObjectId().toString(),
    });

    expect(view.context.kind).toBe('keypoint');
    expect(view.context.title).toBe('Chiếu dời đô năm 1010');
    expect(view.context.entities.map(e => e.id)).toEqual([
      'ly_thai_to',
      'thang_long',
    ]);
  });

  it('rejects both ids, unknown entities and a missing keypoint', async () => {
    const s = setup();
    await expect(
      s.service.createConversation(USER, {
        entityId: 'tran_hung_dao',
        keypointId: 'x',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    await expect(
      s.service.createConversation(USER, { entityId: 'nguoi_bia' }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    s.keypointRepository.findEntityContextById.mockResolvedValueOnce(null);
    await expect(
      s.service.createConversation(USER, { keypointId: 'x' }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });
});

describe('CoachService.ask — guards', () => {
  it('403 when the coach is disabled', async () => {
    const s = setup({ enabled: false });
    await expect(ask(s, 'Trần Hưng Đạo là ai?')).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
  });

  it('404 when the conversation is not the user’s', async () => {
    const s = setup({ conversation: null });
    await expect(ask(s, 'Trần Hưng Đạo là ai?')).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });
  });

  it('429 once the daily limit is reached', async () => {
    const s = setup({ limit: 5, asked: 5 });
    await expect(ask(s, 'Trần Hưng Đạo là ai?')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(s.turnRepository.createTurn).not.toHaveBeenCalled();
  });

  it('400 for blank or over-long questions', async () => {
    const s = setup();
    await expect(ask(s, '   ')).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
    await expect(ask(s, 'a'.repeat(501))).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });
});
