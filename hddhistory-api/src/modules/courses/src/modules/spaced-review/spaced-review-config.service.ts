import { Injectable, OnModuleInit } from '@nestjs/common';

import { RequestService } from '@base/service/request.service';

import { UpdateSpacedReviewConfigDto } from './dto/spaced-review-config.dto';
import { IGrsrParams, resolveGrsrParams } from './grsr/grsr.params';
import { SpacedReviewConfigRepository } from './repository/spaced-review-config.repository';
import { SpacedReviewConfig } from './schema/spaced-review-config.schema';
import { applyTestClock, testClockAllowed } from './spaced-review.clock';

export type SpacedReviewConfigView = SpacedReviewConfig & {
  /** Server có cho phép đồng hồ test không (env); chỉ đọc. */
  testClockAllowed: boolean;
};

/** Bỏ các khoá `undefined` (DTO class-transformer để lại). */
const defined = <T extends object>(value: T | undefined): Partial<T> =>
  Object.fromEntries(
    Object.entries(value ?? {}).filter(([, v]) => v !== undefined),
  ) as Partial<T>;

/** Config kèm tham số GRSR đã ghép mặc định — admin luôn thấy đủ trường. */
const withGrsrDefaults = (value: SpacedReviewConfig): SpacedReviewConfig => {
  if (!value) return value;
  applyTestClock(value.testClock);

  return {
    ...value,
    grsr: resolveGrsrParams(value.grsr),
    testClock: {
      enabled: Boolean(value.testClock?.enabled),
      daySeconds: value.testClock?.daySeconds ?? 60,
    },
  };
};

/**
 * Đọc lại DB tối đa mỗi 10 giây — mỗi lần nộp bài cần biết lịch đang dùng,
 * và đồng hồ test đổi trên admin phải có hiệu lực mà không khởi động lại.
 */
const CACHE_MS = 10_000;

@Injectable()
export class SpacedReviewConfigService implements OnModuleInit {
  private cached: { value: SpacedReviewConfig; at: number } | null = null;

  constructor(
    private readonly configRepository: SpacedReviewConfigRepository,
    private readonly requestService: RequestService,
  ) {}

  /** Nạp config lúc khởi động để đồng hồ test áp dụng ngay từ đầu. */
  async onModuleInit(): Promise<void> {
    await this.getConfig().catch(() => undefined);
  }

  /** Cho trang admin: config + server có cho phép đồng hồ test không. */
  async getConfigView(): Promise<SpacedReviewConfigView> {
    return {
      ...(await this.getConfig()),
      testClockAllowed: testClockAllowed(),
    };
  }

  async getConfig(): Promise<SpacedReviewConfig> {
    const value = withGrsrDefaults(
      await this.configRepository.findOrCreateDefault(),
    );
    this.cached = { value, at: Date.now() };

    return value;
  }

  /** Bản có cache cho đường nộp bài / job. */
  async current(): Promise<SpacedReviewConfig> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) {
      return this.cached.value;
    }

    return this.getConfig();
  }

  /** Cập nhật từng phần: chỉ trường có trong body mới đổi. */
  async updateConfig(
    dto: UpdateSpacedReviewConfigDto,
  ): Promise<SpacedReviewConfigView> {
    const patch: Partial<SpacedReviewConfig> = {};
    if (dto.scheduler !== undefined) patch.scheduler = dto.scheduler;
    if (dto.optimizeEnabled !== undefined) {
      patch.optimizeEnabled = dto.optimizeEnabled;
    }
    if (dto.minReviewsForOptimize !== undefined) {
      patch.minReviewsForOptimize = dto.minReviewsForOptimize;
    }
    if (dto.testClock !== undefined) {
      const stored = (await this.configRepository.findOrCreateDefault())
        .testClock;
      patch.testClock = {
        enabled: Boolean(stored?.enabled),
        daySeconds: stored?.daySeconds ?? 60,
        ...defined(dto.testClock),
      };
    }
    if (dto.grsr !== undefined) {
      const stored = (await this.configRepository.findOrCreateDefault()).grsr;
      patch.grsr = {
        ...(stored ?? {}),
        ...defined(dto.grsr),
        classWeights: {
          ...(stored?.classWeights ?? {}),
          ...defined(dto.grsr.classWeights),
        } as IGrsrParams['classWeights'],
      } as Partial<IGrsrParams>;
    }

    const value = await this.configRepository.upsertConfig(
      patch,
      this.requestService.user,
    );
    this.cached = { value: withGrsrDefaults(value), at: Date.now() };

    return { ...this.cached.value, testClockAllowed: testClockAllowed() };
  }

  /** Tham số GRSR đang dùng (đã ghép mặc định). */
  async grsrParams(): Promise<IGrsrParams> {
    return resolveGrsrParams((await this.current()).grsr);
  }
}
