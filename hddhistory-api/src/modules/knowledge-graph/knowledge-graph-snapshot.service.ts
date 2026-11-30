import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { KgSnapshot } from './interface/kg-snapshot.interface';
import { KnowledgeGraphRepository } from './repository/knowledge-graph.repository';
import { buildKgSnapshot } from './util/kg-snapshot.builder';

export const KG_SNAPSHOT_UNAVAILABLE_MESSAGE =
  'Tư liệu lịch sử tạm thời chưa truy cập được';

/**
 * Cả đồ thị tri thức trong bộ nhớ, cho những nơi cần duyệt nhiều bước mỗi
 * request (coach lịch sử) mà không muốn mỗi câu hỏi là một loạt vòng đi-về
 * tới Neo4j.
 *
 * - Nạp lười ở lần gọi đầu tiên; các lần gọi đồng thời dùng chung một lượt nạp.
 * - Quá [STALE_AFTER_MS] thì lần gọi kế tiếp vẫn nhận bản cũ ngay, còn bản mới
 *   nạp ở nền (stale-while-revalidate). Đồ thị chỉ đổi khi chạy seeder, nên vài
 *   phút trễ không đáng để bắt người hỏi chờ.
 * - Neo4j hỏng khi chưa có bản nào → 503 với thông điệp tiếng Việt. Đã có bản
 *   thì giữ bản cũ; lần thử lại nền kế tiếp chờ ít nhất [RETRY_AFTER_FAILURE_MS]
 *   để một Neo4j đang chết không bị gõ cửa ở mọi request.
 */
@Injectable()
export class KnowledgeGraphSnapshotService {
  static readonly STALE_AFTER_MS = 10 * 60 * 1000;
  static readonly RETRY_AFTER_FAILURE_MS = 60 * 1000;

  private readonly logger = new Logger(KnowledgeGraphSnapshotService.name);
  private snapshot: KgSnapshot | null = null;
  private loading: Promise<KgSnapshot> | null = null;
  private retryNotBefore = 0;

  constructor(
    private readonly knowledgeGraphRepository: KnowledgeGraphRepository,
  ) {}

  async get(): Promise<KgSnapshot> {
    const current = this.snapshot;

    if (!current) {
      try {
        return await this.load();
      } catch (error) {
        this.logger.error(
          `Không nạp được bản chụp đồ thị: ${this.describe(error)}`,
        );
        throw new ServiceUnavailableException(KG_SNAPSHOT_UNAVAILABLE_MESSAGE);
      }
    }

    if (this.shouldRefresh(current)) {
      // Nền: người gọi nhận bản cũ ngay. Lỗi đã được ghi log trong `load`.
      this.load().catch(() => undefined);
    }

    return current;
  }

  private shouldRefresh(current: KgSnapshot): boolean {
    if (this.loading) return false;
    const now = Date.now();
    if (now < this.retryNotBefore) return false;

    return (
      now - current.loadedAt.getTime() >=
      KnowledgeGraphSnapshotService.STALE_AFTER_MS
    );
  }

  /** Một lượt nạp tại một thời điểm; lượt đang chạy được dùng chung. */
  private load(): Promise<KgSnapshot> {
    if (this.loading) return this.loading;

    const loading = this.fetchAndBuild();
    this.loading = loading;
    // Gỡ cờ khi lượt nạp xong, dù thành hay bại. Handler này đăng ký trước mọi
    // `await` của người gọi nên chạy trước họ.
    loading
      .finally(() => {
        if (this.loading === loading) this.loading = null;
      })
      .catch(() => undefined);

    return loading;
  }

  private async fetchAndBuild(): Promise<KgSnapshot> {
    try {
      const rows = await this.knowledgeGraphRepository.loadSnapshot();
      const snapshot = buildKgSnapshot(rows, new Date());
      this.snapshot = snapshot;
      this.retryNotBefore = 0;

      const dropped = rows.entities.length - snapshot.entities.size;
      this.logger.log(
        `Đã nạp bản chụp đồ thị: ${snapshot.entities.size} thực thể, ` +
          `${rows.relations.length} quan hệ, ${rows.claims.length} nhận định` +
          (dropped > 0 ? ` (bỏ ${dropped} thực thể không hợp lệ)` : ''),
      );

      return snapshot;
    } catch (error) {
      this.retryNotBefore =
        Date.now() + KnowledgeGraphSnapshotService.RETRY_AFTER_FAILURE_MS;
      if (this.snapshot) {
        this.logger.warn(
          `Nạp lại bản chụp đồ thị lỗi, giữ bản cũ: ${this.describe(error)}`,
        );
      }
      throw error;
    }
  }

  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
