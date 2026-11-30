import { Logger } from '@nestjs/common';

/**
 * Đồng hồ lịch ôn. Mặc định một "ngày" lịch ôn là 86 400 s thật.
 *
 * Chỉ để test tay ở máy local: admin bật "Đồng hồ test" trên trang "Lịch ôn"
 * (`testClock: { enabled, daySeconds }` trong spaced_review_configs) thì một
 * ngày lịch ôn dài `daySeconds` giây ở MỌI chỗ đổi ngày ↔ thời gian (Leitner,
 * FSRS-6, GRSR, lan truyền), nên cả lịch co lại nhất quán.
 *
 * Server chỉ nghe theo khi env `SPACED_REVIEW_TEST_CLOCK_ALLOWED=true` và
 * `NODE_ENV` không phải `production`; ngược lại giá trị lưu bị bỏ qua.
 */
export const REAL_DAY_SECONDS = 86_400;
export const MIN_TEST_DAY_SECONDS = 10;

export interface ITestClock {
  enabled?: boolean;
  daySeconds?: number;
}

const logger = new Logger('SpacedReviewClock');
let activeDaySeconds = REAL_DAY_SECONDS;

/** Server có cho phép đồng hồ test không (env, không đổi lúc chạy). */
export const testClockAllowed = (
  env: NodeJS.ProcessEnv = process.env,
): boolean =>
  env.NODE_ENV !== 'production' &&
  env.SPACED_REVIEW_TEST_CLOCK_ALLOWED === 'true';

/** Số giây của một ngày lịch ôn ứng với cấu hình đã lưu. */
export const resolveDaySeconds = (
  testClock: ITestClock | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): number => {
  if (!testClock?.enabled || !testClockAllowed(env)) return REAL_DAY_SECONDS;
  const seconds = Number(testClock.daySeconds);
  if (!Number.isFinite(seconds) || seconds < MIN_TEST_DAY_SECONDS) {
    return REAL_DAY_SECONDS;
  }

  return Math.min(seconds, REAL_DAY_SECONDS);
};

/** Áp cấu hình vừa đọc (config service gọi mỗi lần nạp lại config). */
export const applyTestClock = (
  testClock: ITestClock | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): void => {
  const next = resolveDaySeconds(testClock, env);
  if (next !== activeDaySeconds) {
    logger.warn(
      next === REAL_DAY_SECONDS
        ? 'Tắt đồng hồ test: 1 ngày lịch ôn = 86400 s'
        : `Đồng hồ test: 1 ngày lịch ôn = ${next} s`,
    );
  }
  activeDaySeconds = next;
};

/** Độ dài một ngày lịch ôn, tính bằng ms. */
export const dayMs = (): number => activeDaySeconds * 1000;

/** Số ngày thật trên một ngày lịch ôn (1 khi không bật đồng hồ test). */
const speedUp = (): number => REAL_DAY_SECONDS / activeDaySeconds;

/**
 * ts-fsrs tự tính số ngày trôi qua từ các mốc Date. Đưa cho nó "giờ ảo"
 * (thời gian thật × hệ số tăng tốc) để R, khoảng ôn và hạn ôn khớp với
 * ngày lịch ôn đã co; đổi kết quả về giờ thật bằng `fromFsrsClock`.
 */
export const toFsrsClock = (at: Date): Date => {
  const k = speedUp();

  return k === 1 ? at : new Date(at.getTime() * k);
};

export const fromFsrsClock = (at: Date): Date => {
  const k = speedUp();

  return k === 1 ? at : new Date(at.getTime() / k);
};
