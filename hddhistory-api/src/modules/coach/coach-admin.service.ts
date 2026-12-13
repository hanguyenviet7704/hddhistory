import { Injectable } from '@nestjs/common';

import { IUserMeta } from '@base/database/mongodb/abstract.interface';

import { CoachGraph, ICoachRefs } from './coach.graph';
import { COACH_ENGINE } from './enum/coach.enum';
import {
  ListCoachTurnsDto,
  UpdateCoachConfigDto,
} from './dto/coach-request.dto';
import {
  CoachAdminTurnPage,
  CoachConfigView,
  ICoachConfig,
} from './interface/coach.interface';
import { HistoryCoachConfigRepository } from './repository/history-coach-config.repository';
import { HistoryCoachTurnRepository } from './repository/history-coach-turn.repository';
import { HistoryCoachTurn } from './schema/history-coach-turn.schema';
import { refIdsFor, toAdminTurnView } from './util/coach-view.mapper';

/** Cấu hình và nhật ký câu hỏi của coach cho trang admin (design §7). */
@Injectable()
export class CoachAdminService {
  constructor(
    private readonly configRepository: HistoryCoachConfigRepository,
    private readonly turnRepository: HistoryCoachTurnRepository,
    private readonly graph: CoachGraph,
  ) {}

  async getConfig(): Promise<CoachConfigView> {
    return this.toView(await this.configRepository.getConfig());
  }

  /** Cập nhật từng phần — trường vắng giữ nguyên; model rỗng/null = dùng mặc định. */
  async updateConfig(
    dto: UpdateCoachConfigDto,
    user?: IUserMeta,
  ): Promise<CoachConfigView> {
    const patch: Partial<ICoachConfig> = {};
    if (typeof dto.enabled === 'boolean') patch.enabled = dto.enabled;
    if (dto.model !== undefined) patch.model = dto.model?.trim() || null;
    if (typeof dto.dailyQuestionLimit === 'number') {
      patch.dailyQuestionLimit = dto.dailyQuestionLimit;
    }

    return this.toView(await this.configRepository.upsertConfig(patch, user));
  }

  /** Nhật ký câu hỏi, mới nhất trước. */
  async listTurns(dto: ListCoachTurnsDto): Promise<CoachAdminTurnPage> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const { items, total } = await this.turnRepository.findPageForAdmin({
      status: dto.status,
      q: dto.q,
      page,
      limit,
    });
    const refs = await this.refsOrNull(items);

    return {
      items: items.map(turn => toAdminTurnView(turn, refs)),
      total,
      page,
      limit,
    };
  }

  /** Nhật ký vẫn đọc được khi đồ thị chết — đó chính là lúc cần đọc nó. */
  private async refsOrNull(turns: HistoryCoachTurn[]): Promise<ICoachRefs | null> {
    try {
      return await this.graph.refs(refIdsFor(turns));
    } catch {
      return null;
    }
  }

  private toView(config: ICoachConfig): CoachConfigView {
    return {
      enabled: config.enabled,
      model: config.model,
      // Không còn LLM: giữ trường cho admin cũ, giá trị là tên bộ luật.
      defaultModel: COACH_ENGINE,
      dailyQuestionLimit: config.dailyQuestionLimit,
    };
  }
}
