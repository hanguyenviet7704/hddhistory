/**
 * Màn làm quen lần đầu (`/bat-dau`) — kiểu dữ liệu và luật thuần.
 *
 * Bám `lib/src/onboard_v2/` của app: nội dung lấy từ `GET /onboarding-config`
 * (admin soạn), câu 1/2/3 từ `GET /onboarding-taxonomy`. Chỉ dùng import
 * tương đối và `import type` để `node --test` chạy thẳng được file này.
 */

/** Chuỗi đa ngôn ngữ của config (`{ vi, en }`). Web chỉ đọc `vi`. */
export type Lang = { vi?: string; en?: string } | undefined;

export interface AgeOption {
  key: string;
  label?: Lang;
  order?: number;
}

export interface PathItem {
  key: string;
  label?: Lang;
  order?: number;
}

export interface OnboardingConfig {
  age?: { headingTemplate?: Lang; options?: AgeOption[] };
  paths?: {
    heading?: Lang;
    headingHighlight?: Lang;
    helper?: Lang;
    maxSelect?: number;
    items?: PathItem[];
  };
  desire?: { heading?: Lang; headingHighlight?: Lang; helper?: Lang };
  how?: {
    eyebrow?: Lang;
    heading?: Lang;
    headingHighlight?: Lang;
    steps?: { title?: Lang; body?: Lang }[];
    footer?: Lang;
    ctaLabel?: Lang;
  };
  loading?: { heading?: Lang; headingHighlight?: Lang; lines?: Lang[] };
}

export interface TaxonomyBranch {
  code: string;
  label?: Lang;
  subtitle?: Lang;
  order?: number;
  isSelectable?: boolean;
  isActive?: boolean;
}

export interface TaxonomyPackage {
  code: string;
  branchCode: string;
  problemLabel?: Lang;
  desireLabel?: Lang;
  order?: number;
  isActive?: boolean;
}

export interface Taxonomy {
  branches: TaxonomyBranch[];
  packages: TaxonomyPackage[];
}

export interface RecommendedCourse {
  _id: string;
  /** Khoá học lưu tiêu đề đa ngôn ngữ; bản cũ có thể là chuỗi. */
  title?: string | Lang;
  description?: string | Lang;
  image?: string;
  numberOfLesson?: number;
}

/** Chữ tiếng Việt của config, rỗng thì lấy câu mặc định (copy của app). */
export function vi(value: Lang, fallback: string): string {
  const text = value?.vi?.trim();
  return text ? text : fallback;
}

/** Chuỗi hoặc chuỗi đa ngôn ngữ → chữ tiếng Việt. */
export function text(value: string | Lang, fallback = ''): string {
  return typeof value === 'string' ? value || fallback : vi(value, fallback);
}

const byOrder = <T extends { order?: number }>(a: T, b: T) =>
  (a.order ?? 0) - (b.order ?? 0);

/**
 * Các lựa chọn của câu 1 (lĩnh vực).
 *
 * Taxonomy là nguồn chính như app. Khi taxonomy còn trống (admin chưa soạn),
 * app chỉ hiện "Thử lại/Bỏ qua"; web dùng tạm danh sách lộ trình trong config
 * (`paths.items`) để câu hỏi vẫn có nghĩa — mã gửi lên vẫn là `branchCodes`,
 * server không khớp thì tự bù khoá học phổ biến.
 */
export function branchOptions(
  taxonomy: Taxonomy | null,
  config: OnboardingConfig | null,
): { code: string; label: string }[] {
  const fromTaxonomy = (taxonomy?.branches ?? [])
    .filter((b) => b.isSelectable !== false && b.isActive !== false)
    .sort(byOrder)
    .map((b) => ({ code: b.code, label: vi(b.label, b.code) }));
  if (fromTaxonomy.length) return fromTaxonomy;
  return [...(config?.paths?.items ?? [])]
    .sort(byOrder)
    .map((p) => ({ code: p.key, label: vi(p.label, p.key) }));
}

function packagesOf(taxonomy: Taxonomy, branchCode: string): TaxonomyPackage[] {
  return taxonomy.packages
    .filter((p) => p.branchCode === branchCode && p.isActive !== false)
    .sort(byOrder);
}

export const MAX_PROBLEM_OPTIONS = 10;

/**
 * Câu 2: xoay vòng theo THỨ TỰ người học chọn nhánh, mỗi nhánh lấy gói theo
 * `order`, dừng ở 10 (một nhánh thì lấy hết). Đúng `OnboardV2SelectionRules`.
 */
export function problemOptions(
  taxonomy: Taxonomy,
  branchCodesInOrder: string[],
): TaxonomyPackage[] {
  if (!branchCodesInOrder.length) return [];
  const queues = branchCodesInOrder.map((code) => packagesOf(taxonomy, code));
  const cap =
    branchCodesInOrder.length === 1 ? queues[0].length : MAX_PROBLEM_OPTIONS;
  const out: TaxonomyPackage[] = [];
  for (let i = 0; out.length < cap && queues.some((q) => i < q.length); i++) {
    for (const q of queues) {
      if (out.length >= cap) break;
      if (i < q.length) out.push(q[i]);
    }
  }
  return out;
}

/** Hạt giống ổn định theo BỘ gói (không theo thứ tự) để quay lại không xáo. */
export function seedFor(packageCodes: string[]): number {
  let hash = 0;
  for (const ch of [...packageCodes].sort().join('|')) {
    hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  }
  return hash >>> 0;
}

/** Bộ sinh số giả ngẫu nhiên có hạt giống (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Câu 3. Một gói: mọi mong muốn cùng nhánh. Hai gói: hai gói đó + mỗi gói một
 * gói ngẫu nhiên cùng nhánh (không trùng). Từ ba gói: chỉ các gói đã chọn.
 */
export function desireOptions(
  taxonomy: Taxonomy,
  packageCodesInOrder: string[],
): TaxonomyPackage[] {
  const selected = packageCodesInOrder
    .map((code) => taxonomy.packages.find((p) => p.code === code))
    .filter((p): p is TaxonomyPackage => !!p);
  if (!selected.length) return [];
  if (selected.length === 1) return packagesOf(taxonomy, selected[0].branchCode);
  if (selected.length >= 3) return selected;

  const random = seeded(seedFor(packageCodesInOrder));
  const out = [...selected];
  const taken = new Set(selected.map((p) => p.code));
  for (const p of selected) {
    const pool = packagesOf(taxonomy, p.branchCode).filter(
      (x) => !taken.has(x.code),
    );
    if (!pool.length) continue;
    const pick = pool[Math.floor(random() * pool.length)];
    taken.add(pick.code);
    out.push(pick);
  }
  return out;
}
