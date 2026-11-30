/**
 * Tham số GRSR = FSRS-6 + lan truyền quên trên đồ thị tri thức + chọn phiên theo
 * ngân sách. Admin chỉnh ở trang "Lịch ôn"; trường thiếu → mặc định ở đây.
 */
/** Lớp quan hệ — mỗi lớp một trọng số W_c. */
export enum GrsrRelationClass {
  PREREQUISITE = 'prerequisite',
  CAUSAL = 'causal',
  PART_WHOLE = 'part_whole',
  TEMPORAL = 'temporal',
  PARTICIPATION = 'participation',
  KINSHIP = 'kinship',
  PLACE = 'place',
  /** Loại quan hệ chưa được xếp lớp (dữ liệu đồ thị soạn tiếp sau). */
  OTHER = 'other',
}

export type GrsrClassWeights = Record<GrsrRelationClass, number>;

/** Trọng số đặt tay theo thứ tự ưu tiên (không học từ dữ liệu). */
export const GRSR_DEFAULT_CLASS_WEIGHTS: Readonly<GrsrClassWeights> =
  Object.freeze({
    [GrsrRelationClass.PREREQUISITE]: 1.0,
    [GrsrRelationClass.CAUSAL]: 1.0,
    [GrsrRelationClass.PART_WHOLE]: 0.8,
    [GrsrRelationClass.TEMPORAL]: 0.6,
    [GrsrRelationClass.PARTICIPATION]: 0.5,
    [GrsrRelationClass.KINSHIP]: 0.3,
    [GrsrRelationClass.PLACE]: 0.2,
    [GrsrRelationClass.OTHER]: 0.3,
  });

const CLASS_TYPES: Record<GrsrRelationClass, readonly string[]> = {
  [GrsrRelationClass.PREREQUISITE]: [
    'prerequisite_of',
    'tien_de_cua',
    'is_prerequisite_of',
  ],
  [GrsrRelationClass.CAUSAL]: ['led_to', 'resulted_in'],
  [GrsrRelationClass.PART_WHOLE]: ['part_of', 'renamed_from'],
  [GrsrRelationClass.TEMPORAL]: [
    'preceded',
    'followed',
    'succeeded',
    'contemporary_with',
    'ruled_during',
  ],
  [GrsrRelationClass.PARTICIPATION]: [
    'participated_in', 'led', 'served', 'opposed', 'founded', 'defeated',
    'initiated', 'ended', 'authored', 'built', 'controlled', 'developed',
    'declared', 'conquered', 'commissioned_by', 'allied_with', 'imposed_on',
    'enacted', 'ruled',
  ],
  [GrsrRelationClass.KINSHIP]: [
    'child_of',
    'married',
    'sibling_of',
    'considered_ancestor_of',
  ],
  [GrsrRelationClass.PLACE]: [
    'occurred_at',
    'native_of',
    'capital_at',
    'border_at',
    'moved_capital_to',
    'worships',
  ],
  [GrsrRelationClass.OTHER]: [],
};

const TYPE_TO_CLASS = new Map<string, GrsrRelationClass>(
  (Object.keys(CLASS_TYPES) as GrsrRelationClass[]).flatMap(cls =>
    CLASS_TYPES[cls].map(type => [type, cls] as [string, GrsrRelationClass]),
  ),
);

/** Loại quan hệ → lớp; loại lạ → `other`. */
export const relationClassOf = (type: string): GrsrRelationClass =>
  TYPE_TO_CLASS.get(type) ?? GrsrRelationClass.OTHER;

/** Toàn bộ bảng ánh xạ (cho tài liệu/kiểm thử). */
export const GRSR_RELATION_CLASS_TYPES = CLASS_TYPES;

/** Quy tắc chọn phiên dưới ngân sách T_max. */
export enum GrsrSessionRule {
  /** Tham lam theo (g − β·δLoad)/c (mặc định). */
  GAIN = 'gain',
  /** Lấy theo thứ tự đến hạn cho tới khi hết ngân sách (bỏ bộ tối ưu). */
  DUE_FIRST = 'due_first',
}

export interface IGrsrParams {
  /** α — cường độ lan truyền. */
  alpha: number;
  /** γ — hệ số suy giảm theo số bước. */
  gamma: number;
  /** k — số bước tối đa (1 hoặc 2). */
  hops: number;
  /** ρ_max — phần độ bền tối đa bị trừ trong một lần nộp. */
  rhoMax: number;
  classWeights: GrsrClassWeights;
  /**
   * Trọng số khi hai keypoint cùng nhắc tới MỘT thực thể a (khoảng cách 0),
   * trước khi chia √m_a (m_a = số keypoint của người học nhắc tới a).
   */
  sharedEntityWeight: number;
  /** β — phạt tải nhận thức cho mỗi thời kỳ lịch sử thêm vào phiên. */
  beta: number;
  /** T_max — ngân sách thời gian một phiên (giây), 180–420. */
  budgetSeconds: number;
  /** R_target — xác suất nhớ mục tiêu khi đến hạn. */
  targetRetention: number;
  /** τ̄ — giây/câu; null → trung vị `responseTimeMs` đã ghi, thiếu thì 18. */
  secondsPerQuestion: number | null;
  /** Δt — tầm nhìn (ngày) khi ước lượng lợi ích một lần ôn. */
  horizonDays: number;
  /**
   * κ_max — mỗi keypoint sai chỉ đẩy tối đa chừng này keypoint có liên kết
   * mạnh nhất (cũng áp cho phần lợi ích dây chuyền). 0 = không giới hạn.
   */
  maxTargetsPerFailure: number;
  /** ε — bỏ thay đổi có phần trừ min(ΔS, ρ_max) nhỏ hơn mức này. */
  minDelta: number;
  sessionRule: GrsrSessionRule;
}

export const GRSR_FALLBACK_SECONDS_PER_QUESTION = 18;
/** Số mẫu `responseTimeMs` tối thiểu để dùng trung vị thay hằng số. */
export const GRSR_MIN_TIME_SAMPLES = 20;

/** Tinh chỉnh trên tập kiểm định (thesis exp/tune): không cấu hình nào hơn
 * FSRS-6 → chọn cấu hình ít hại nhất (α·κ < ε, phiên theo hạn). */
export const GRSR_DEFAULT_PARAMS: Readonly<IGrsrParams> = Object.freeze({
  alpha: 0.05,
  gamma: 0.3,
  hops: 1,
  rhoMax: 0.5,
  classWeights: { ...GRSR_DEFAULT_CLASS_WEIGHTS },
  sharedEntityWeight: 0.25,
  beta: 0.02,
  budgetSeconds: 300,
  targetRetention: 0.9,
  secondsPerQuestion: null,
  horizonDays: 7,
  maxTargetsPerFailure: 5,
  minDelta: 0.05,
  sessionRule: GrsrSessionRule.DUE_FIRST,
});

/** Tham số bản giao đầu (trước tinh chỉnh) — cho kiểm thử và so sánh. */
export const GRSR_V1_PARAMS: Readonly<Partial<IGrsrParams>> = Object.freeze({
  alpha: 1.0,
  gamma: 0.5,
  hops: 2,
  sharedEntityWeight: 0.5,
  maxTargetsPerFailure: 0,
  minDelta: 0.01,
  sessionRule: GrsrSessionRule.GAIN,
});

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Ghép tham số đã lưu (có thể thiếu trường) với mặc định. */
export const resolveGrsrParams = (
  stored?: Partial<IGrsrParams> | null,
): IGrsrParams => {
  const d = GRSR_DEFAULT_PARAMS;
  const s = stored ?? {};
  const weights = { ...d.classWeights };
  for (const cls of Object.values(GrsrRelationClass)) {
    weights[cls] = num(s.classWeights?.[cls], weights[cls]);
  }

  return {
    alpha: num(s.alpha, d.alpha),
    gamma: num(s.gamma, d.gamma),
    hops: Math.min(2, Math.max(1, Math.round(num(s.hops, d.hops)))),
    rhoMax: num(s.rhoMax, d.rhoMax),
    classWeights: weights,
    sharedEntityWeight: num(s.sharedEntityWeight, d.sharedEntityWeight),
    beta: num(s.beta, d.beta),
    budgetSeconds: num(s.budgetSeconds, d.budgetSeconds),
    targetRetention: num(s.targetRetention, d.targetRetention),
    secondsPerQuestion:
      s.secondsPerQuestion == null ? null : num(s.secondsPerQuestion, null),
    horizonDays: num(s.horizonDays, d.horizonDays),
    maxTargetsPerFailure: Math.max(
      0,
      Math.round(num(s.maxTargetsPerFailure, d.maxTargetsPerFailure)),
    ),
    minDelta: num(s.minDelta, d.minDelta),
    sessionRule: Object.values(GrsrSessionRule).includes(
      s.sessionRule as GrsrSessionRule,
    )
      ? (s.sessionRule as GrsrSessionRule)
      : d.sessionRule,
  };
};
