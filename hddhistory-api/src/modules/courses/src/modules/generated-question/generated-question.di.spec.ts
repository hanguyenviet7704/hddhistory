import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';

import { Configuration } from '@base/config/configuration';
import { RequestService } from '@base/service/request.service';
import { KnowledgeGraphSnapshotService } from 'src/modules/knowledge-graph/knowledge-graph-snapshot.service';

import { GeneratedQuestionController } from './generated-question.controller';
import { GeneratedQuestionModule } from './generated-question.module';
import { GeneratedQuestion } from './schema/generated-question.schema';
import { Keypoint } from '../keypoint/schema/keypoint.schema';
import { LearningItem } from '../learning-item/schema/learning-item.schema';

// `ConfigurationProvider` dựng `new Configuration()` lúc import, kiểm env bắt
// buộc (JWT_SECRET…) — spec không được phụ thuộc .env của máy.
jest.mock('@base/config/configuration.provider', () => ({
  ConfigurationProvider: {
    provide: jest.requireActual('@base/config/configuration').Configuration,
    useValue: { getGeminiApiKey: undefined, getGeminiModel: undefined },
  },
}));

/**
 * Mọi provider module khai dựng được qua injector thật của Nest (cùng cách
 * `coach-di.check.ts`, repo không có `@nestjs/testing`) — chỉ thay hạ tầng
 * (Mongo, Neo4j, request) bằng giả. Bắt lỗi "provider thiếu phụ thuộc" mà tsc
 * và nest build không thấy.
 */
describe('GeneratedQuestionModule DI', () => {
  const meta = (key: string) =>
    Reflect.getMetadata(key, GeneratedQuestionModule) as any[];
  const providers = meta('providers');
  const tokenOf = (p: any) => (typeof p === 'function' ? p : p.provide);

  it('resolves every provider declared by the module', async () => {
    @Module({
      providers: [
        ...providers,
        { provide: getConnectionToken(), useValue: {} },
        { provide: getModelToken(GeneratedQuestion.name), useValue: {} },
        { provide: getModelToken(Keypoint.name), useValue: {} },
        { provide: getModelToken(LearningItem.name), useValue: {} },
        { provide: KnowledgeGraphSnapshotService, useValue: {} },
        { provide: RequestService, useValue: { user: null } },
      ],
    })
    class Harness {}

    const app = await NestFactory.createApplicationContext(Harness, {
      logger: false,
      abortOnError: false,
    });
    try {
      expect(app.get(Configuration)).toBeDefined();
      for (const p of providers) expect(app.get(tokenOf(p))).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('controller only depends on providers of the module', () => {
    const deps: any[] =
      Reflect.getMetadata('design:paramtypes', GeneratedQuestionController) ?? [];
    const tokens = new Set(providers.map(tokenOf));
    expect(deps.length).toBeGreaterThan(0);
    for (const d of deps) expect(tokens.has(d)).toBe(true);
    expect(meta('controllers')).toContain(GeneratedQuestionController);
  });

  it('imports the KG module (snapshot) and AuthModule (guard context)', () => {
    const names = meta('imports').map(
      i => i?.name ?? i?.forwardRef?.()?.name ?? i?.module?.name,
    );
    expect(names).toEqual(
      expect.arrayContaining(['KnowledgeGraphModule', 'AuthModule']),
    );
  });
});
