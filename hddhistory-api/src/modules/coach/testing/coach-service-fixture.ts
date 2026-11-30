import { Types } from 'mongoose';

import { seedSnapshot } from './coach-test-snapshot';
import { CoachService } from '../coach.service';
import { CoachContextKind } from '../enum/coach.enum';

/** Dựng CoachService với repository giả, cho các spec của service. */
export const snapshot = seedSnapshot();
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
  const snapshotService = { get: jest.fn().mockResolvedValue(snapshot) };

  const service = new CoachService(
    configRepository as any,
    conversationRepository as any,
    turnRepository as any,
    keypointRepository as any,
    snapshotService as any,
  );

  return {
    service,
    configRepository,
    conversationRepository,
    turnRepository,
    keypointRepository,
  };
}

export const ask = (s: ReturnType<typeof setup>, text: string) =>
  s.service.ask(USER, CONVERSATION.toString(), text);

