import { Injectable, Logger } from '@nestjs/common';

import { KgSnapshot } from 'src/modules/knowledge-graph/interface/kg-snapshot.interface';
import { KnowledgeGraphSnapshotService } from 'src/modules/knowledge-graph/knowledge-graph-snapshot.service';

import { GrsrKernel, IGrsrEdge } from './grsr-kernel';
import { IGrsrParams } from './grsr.params';

export interface IGrsrGraph {
  kernel: GrsrKernel;
  /** Thực thể → thời kỳ (cho tải nhận thức của phiên). */
  periodOf: ReadonlyMap<string, string>;
}

/** Mọi quan hệ của bản chụp (mỗi quan hệ một lần, theo `head`). */
export const snapshotEdges = (snapshot: KgSnapshot): IGrsrEdge[] => {
  const edges: IGrsrEdge[] = [];
  for (const list of snapshot.outgoing.values()) {
    for (const r of list) edges.push({ head: r.head, type: r.type, tail: r.tail });
  }

  return edges;
};

/**
 * Nhân GRSR dựng từ bản chụp đồ thị trong bộ nhớ, nhớ theo (phiên bản bản
 * chụp, W_c, γ, k): đồ thị chỉ đổi khi chạy seeder, tham số chỉ đổi khi admin
 * lưu, nên mỗi lần nộp bài chỉ còn tra hàng K đã tính.
 *
 * Đồ thị không nạp được → null: GRSR khi đó chạy như FSRS thuần (không lan
 * truyền, lợi ích dây chuyền = 0), không bao giờ làm hỏng lần ôn.
 */
@Injectable()
export class GrsrKernelService {
  private readonly logger = new Logger(GrsrKernelService.name);
  private cached: { key: string; graph: IGrsrGraph } | null = null;

  constructor(private readonly snapshotService: KnowledgeGraphSnapshotService) {}

  async graph(params: IGrsrParams): Promise<IGrsrGraph | null> {
    let snapshot: KgSnapshot;
    try {
      snapshot = await this.snapshotService.get();
    } catch (error: any) {
      this.logger.warn(`GRSR: không có đồ thị, bỏ lan truyền: ${error?.message}`);

      return null;
    }

    const key = [
      snapshot.loadedAt.getTime(),
      params.gamma,
      params.hops,
      JSON.stringify(params.classWeights),
    ].join('|');
    if (this.cached?.key === key) return this.cached.graph;

    const kernel = new GrsrKernel(
      snapshotEdges(snapshot),
      params.classWeights,
      params.gamma,
      params.hops,
    );
    const periodOf = new Map<string, string>();
    for (const entity of snapshot.entities.values()) {
      if (entity.periodId) periodOf.set(entity.id, entity.periodId);
    }
    const graph = { kernel, periodOf };
    this.cached = { key, graph };

    return graph;
  }
}

/** Thời kỳ xuất hiện nhiều nhất trong các thực thể của một keypoint. */
export const periodOfKeypoint = (
  entityIds: readonly string[],
  periodOf: ReadonlyMap<string, string>,
): string | null => {
  const count = new Map<string, number>();
  let best: string | null = null;
  for (const id of entityIds) {
    const p = periodOf.get(id);
    if (!p) continue;
    const n = (count.get(p) ?? 0) + 1;
    count.set(p, n);
    if (!best || n > (count.get(best) ?? 0)) best = p;
  }

  return best;
};
