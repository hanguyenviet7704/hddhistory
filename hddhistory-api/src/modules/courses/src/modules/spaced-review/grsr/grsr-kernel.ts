import {
  GrsrClassWeights,
  GrsrRelationClass,
  relationClassOf,
} from './grsr.params';

export interface IGrsrEdge {
  head: string;
  type: string;
  tail: string;
}

/** Một ô K_ij kèm đường đi đóng góp nhiều nhất (để ghi log / giải thích). */
export interface IGrsrKernelEntry {
  /** K_ij = Σ_{d≤k} γ^d (Â^d)_ij. */
  weight: number;
  /** Số bước của đường đóng góp nhiều nhất (1 hoặc 2). */
  hops: number;
  /** Thực thể trung gian của đường 2 bước trội nhất; 1 bước → null. */
  via: string | null;
  /** Lớp quan hệ của cạnh đầu tiên (từ nguồn) trên đường trội nhất. */
  relationClass: GrsrRelationClass;
}

interface INeighbour {
  /** Â_ij = A^W_ij / sqrt(d_i d_j). */
  w: number;
  /** Lớp có W lớn nhất trong các cạnh song song giữa i và j. */
  cls: GrsrRelationClass;
}

/** Số hàng K giữ trong bộ nhớ đệm trước khi xoá (đồ thị rất lớn). */
const ROW_CACHE_LIMIT = 50_000;

/**
 * Nhân lan truyền của GRSR trên đồ thị thực thể, dạng thưa.
 *
 *   A^W_ij = Σ_{e∈E(i,j)} W_{c(e)}   (cạnh coi là vô hướng, bỏ khuyên)
 *   Â      = D_W^{-1/2} A^W D_W^{-1/2}
 *   K      = Σ_{d=1}^{k} γ^d Â^d,  đường chéo = 0
 *
 * Â dựng một lần khi khởi tạo; từng hàng K tính lười khi cần và được nhớ lại.
 */
export class GrsrKernel {
  private readonly adj = new Map<string, Map<string, INeighbour>>();
  private readonly rows = new Map<string, Map<string, IGrsrKernelEntry>>();

  constructor(
    edges: Iterable<IGrsrEdge>,
    private readonly classWeights: GrsrClassWeights,
    private readonly gamma: number,
    private readonly hops: number,
  ) {
    const raw = new Map<string, Map<string, INeighbour>>();
    const add = (a: string, b: string, w: number, cls: GrsrRelationClass) => {
      let row = raw.get(a);
      if (!row) raw.set(a, (row = new Map()));
      const cur = row.get(b);
      if (!cur) row.set(b, { w, cls });
      else {
        const stronger = classWeights[cls] > classWeights[cur.cls];
        row.set(b, { w: cur.w + w, cls: stronger ? cls : cur.cls });
      }
    };
    for (const e of edges) {
      if (!e.head || !e.tail || e.head === e.tail) continue;
      const cls = relationClassOf(e.type);
      const w = classWeights[cls];
      if (!(w > 0)) continue;
      add(e.head, e.tail, w, cls);
      add(e.tail, e.head, w, cls);
    }
    const degree = new Map<string, number>();
    for (const [node, row] of raw) {
      let sum = 0;
      for (const n of row.values()) sum += n.w;
      degree.set(node, sum);
    }
    for (const [i, row] of raw) {
      const norm = new Map<string, INeighbour>();
      for (const [j, n] of row) {
        const di = degree.get(i) ?? 1;
        const dj = degree.get(j) ?? 1;
        norm.set(j, { w: n.w / Math.sqrt(di * dj), cls: n.cls });
      }
      this.adj.set(i, norm);
    }
  }

  get nodeCount(): number {
    return this.adj.size;
  }

  hasNode(id: string): boolean {
    return this.adj.has(id);
  }

  /** Hàng i của K (chỉ ô khác 0). */
  row(i: string): ReadonlyMap<string, IGrsrKernelEntry> {
    const cached = this.rows.get(i);
    if (cached) return cached;

    const out = new Map<string, IGrsrKernelEntry>();
    const first = this.adj.get(i);
    if (first) {
      const g1 = this.gamma;
      for (const [j, n] of first) {
        out.set(j, { weight: g1 * n.w, hops: 1, via: null, relationClass: n.cls });
      }
      if (this.hops >= 2) this.addTwoHop(i, first, out);
      out.delete(i);
    }

    if (this.rows.size >= ROW_CACHE_LIMIT) this.rows.clear();
    this.rows.set(i, out);

    return out;
  }

  /** K_ij (0 khi không nối trong k bước). */
  weight(i: string, j: string): number {
    return this.row(i).get(j)?.weight ?? 0;
  }

  private addTwoHop(
    i: string,
    first: Map<string, INeighbour>,
    out: Map<string, IGrsrKernelEntry>,
  ): void {
    const g2 = this.gamma * this.gamma;
    // Đóng góp lớn nhất của một đường 1 bước vào ô j, để so với đường 2 bước.
    const best = new Map<string, number>();
    for (const [j, e] of out) best.set(j, e.weight);

    for (const [m, im] of first) {
      const second = this.adj.get(m);
      if (!second) continue;
      for (const [j, mj] of second) {
        if (j === i) continue;
        const add = g2 * im.w * mj.w;
        const cur = out.get(j);
        if (!cur) {
          out.set(j, { weight: add, hops: 2, via: m, relationClass: im.cls });
          best.set(j, add);
          continue;
        }
        cur.weight += add;
        if (add > (best.get(j) ?? 0)) {
          best.set(j, add);
          cur.hops = 2;
          cur.via = m;
          cur.relationClass = im.cls;
        }
      }
    }
  }
}
