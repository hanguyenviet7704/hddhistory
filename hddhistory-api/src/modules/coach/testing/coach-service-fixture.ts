import { Types } from 'mongoose';

import { ICoachRefs, ICoachTurnResult } from '../coach.graph';
import { CoachService } from '../coach.service';
import {
  CoachContextKind,
  CoachLinkMethod,
  CoachTurnStatus,
} from '../enum/coach.enum';

/**
 * Dựng CoachService với repository và `CoachGraph` giả, cho các spec của
 * service. Hành vi trả lời (nhận diện, dữ kiện, câu chữ) nằm ở kg-service và
 * được đối chiếu với bản TS cũ bằng `tests/test_coach_parity.py` bên đó.
 */
export const ENTITIES: ICoachRefs['entities'] = {
  tran_hung_dao: { id: 'tran_hung_dao', type: 'figure', name: 'Trần Hưng Đạo' },
  ly_thai_to: { id: 'ly_thai_to', type: 'figure', name: 'Lý Thái Tổ' },
  thang_long: { id: 'thang_long', type: 'place', name: 'Thăng Long' },
};

export const TURN: ICoachTurnResult = {
  link: { method: CoachLinkMethod.MATCH, seeds: ['tran_hung_dao'], outOfScope: false },
  outcome: {
    status: CoachTurnStatus.ANSWERED,
    answer: 'Trần Hưng Đạo chỉ huy kháng chiến chống Nguyên Mông [1].',
    facts: [
      { n: 1, text: 'Trần Hưng Đạo — lãnh đạo → Kháng chiến', entityIds: ['tran_hung_dao'], sourceIds: ['s_dvsktt'] },
      { n: 2, text: 'Trần Hưng Đạo — quê ở → Nam Định', entityIds: ['tran_hung_dao'], sourceIds: ['s_sgk'] },
    ],
    citedFacts: [1],
    followUpEntityIds: ['ly_thai_to', 'khong_ton_tai'],
    suggestions: ['Trần Hưng Đạo mất năm nào?'],
  },
};

export function fakeGraph() {
  return {
    turn: jest.fn().mockResolvedValue(TURN),
    refs: jest.fn(async (body: any): Promise<ICoachRefs> => {
      const known = (ids: string[] = []) => ids.filter(id => ENTITIES[id]);
      const out: ICoachRefs = {
        entities: Object.fromEntries(known(body.entityIds).map(id => [id, ENTITIES[id]])),
        sources: Object.fromEntries(
          (body.sourceIds ?? []).map((id: string) => [id, `Nguồn ${id}`]),
        ),
      };
      if (body.contextEntityIds) out.suggestions = body.contextEntityIds.map((id: string) => `Hỏi về ${id}`);
      if (body.candidateEntityIds) {
        out.existing = [...new Set(known(body.candidateEntityIds))].slice(0, body.maxCandidates ?? 5);
      }
      return out;
    }),
  };
}

export const USER = new Types.ObjectId().toString();
export const CONVERSATION = new Types.ObjectId();

export function conversation(overrides: Record<string, unknown> = {}) {
  return {
    _id: CONVERSATION,
    userId: new Types.ObjectId(USER),
    contextKind: CoachContextKind.FREE,
    title: null as string | null,
    contextEntityIds: [] as string[],
    lastEntityIds: [] as string[],
    turnCount: 0,
    createdAt: new Date('2026-09-30T01:00:00Z'),
    ...overrides,
  };
}

export function setup(
  opts: {
    enabled?: boolean;
    limit?: number;
    asked?: number;
    conversation?: Record<string, unknown> | null;
  } = {},
) {
  const configRepository = {
    getConfig: jest.fn().mockResolvedValue({
      enabled: opts.enabled ?? true,
      model: null,
      dailyQuestionLimit: opts.limit ?? 50,
    }),
  };
  const conversationRepository = {
    createConversation: jest.fn(async data => ({
      _id: new Types.ObjectId(),
      createdAt: new Date('2026-09-30T02:00:00Z'),
      lastEntityIds: [],
      turnCount: 0,
      ...data,
    })),
    findOwned: jest
      .fn()
      .mockResolvedValue(
        opts.conversation === null ? null : conversation(opts.conversation),
      ),
    recordTurn: jest.fn().mockResolvedValue(undefined),
  };
  const turnRepository = {
    createTurn: jest.fn(async data => ({
      _id: new Types.ObjectId(),
      createdAt: new Date('2026-09-30T03:00:00Z'),
      ...data,
    })),
    findLatestByConversation: jest.fn().mockResolvedValue([]),
    countByUserSince: jest.fn().mockResolvedValue(opts.asked ?? 0),
  };
  const keypointRepository = {
    findEntityContextById: jest.fn().mockResolvedValue({
      _id: new Types.ObjectId(),
      title: { vi: 'Chiếu dời đô năm 1010' },
      entityIds: ['ly_thai_to', 'khong_co_that', 'thang_long'],
    }),
  };
  const graph = fakeGraph();

  const service = new CoachService(
    configRepository as any,
    conversationRepository as any,
    turnRepository as any,
    keypointRepository as any,
    graph as any,
  );

  return {
    service,
    configRepository,
    conversationRepository,
    turnRepository,
    keypointRepository,
    graph,
  };
}

export const ask = (s: ReturnType<typeof setup>, text: string) =>
  s.service.ask(USER, CONVERSATION.toString(), text);

