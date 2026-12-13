import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { I18nService } from 'nestjs-i18n/dist';

import { RequestService } from '@base/service/request.service';

import { HistoryVideoController } from './history-video.controller';
import { HistoryVideoModule } from './history-video.module';
import { HistoryVideoWatch } from './schema/history-video-watch.schema';
import { HistoryVideo } from './schema/history-video.schema';
import { ContentSource } from '../course-version/content-source.service';
import { CourseVersionModule } from '../course-version/course-version.module';

// `ConfigurationProvider` dựng `new Configuration()` lúc import, kiểm env bắt
// buộc (JWT_SECRET…) — spec không được phụ thuộc .env của máy.
jest.mock('@base/config/configuration.provider', () => ({
  ConfigurationProvider: {
    provide: jest.requireActual('@base/config/configuration').Configuration,
    useValue: {},
  },
}));

/**
 * Cùng cách `generated-question.di.spec.ts`: dựng provider của module qua
 * injector thật, chỉ thay hạ tầng và provider của module được import bằng giả,
 * rồi kiểm rằng chính các module import đó thật sự export provider ấy.
 */
describe('HistoryVideoModule DI', () => {
  const meta = (target: any, key: string) =>
    (Reflect.getMetadata(key, target) as any[]) ?? [];
  const providers = meta(HistoryVideoModule, 'providers');
  const tokenOf = (p: any) => (typeof p === 'function' ? p : p.provide);
  const importNames = () =>
    meta(HistoryVideoModule, 'imports').map(
      i => i?.name ?? i?.forwardRef?.()?.name ?? i?.module?.name,
    );

  it('resolves every provider declared by the module', async () => {
    @Module({
      providers: [
        ...providers,
        { provide: getConnectionToken(), useValue: {} },
        { provide: getModelToken(HistoryVideo.name), useValue: {} },
        { provide: getModelToken(HistoryVideoWatch.name), useValue: {} },
        { provide: ContentSource, useValue: {} },
        { provide: RequestService, useValue: { user: null } },
        { provide: I18nService, useValue: {} },
      ],
    })
    class Harness {}

    const app = await NestFactory.createApplicationContext(Harness, {
      logger: false,
      abortOnError: false,
    });
    try {
      for (const p of providers) expect(app.get(tokenOf(p))).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('controller only depends on providers of the module', () => {
    const deps: any[] =
      Reflect.getMetadata('design:paramtypes', HistoryVideoController) ?? [];
    const tokens = new Set(providers.map(tokenOf));
    expect(deps.length).toBeGreaterThan(0);
    for (const d of deps) expect(tokens.has(d)).toBe(true);
  });

  it('imports the modules that export what the service borrows', () => {
    expect(importNames()).toEqual(
      expect.arrayContaining([
        'CourseVersionModule',
        'AuthModule',
      ]),
    );
    expect(meta(CourseVersionModule, 'exports')).toContain(ContentSource);
  });
});
