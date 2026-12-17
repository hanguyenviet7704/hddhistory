import { PageHeader } from '@/components/page-header';
import { PAGE } from '@/components/ui-classes';

import { mondayIndex } from '@/components/progress/format';
import { Notice, SectionHeader } from '@/components/section';
import { text } from '@/lib/content';
import {
  getAchievements,
  getStreak,
  localToday,
  type Achievement,
  type Streak,
} from '@/lib/progress';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default async function ProgressPage() {
  const today = localToday();

  // Các lời gọi độc lập; mỗi phần tự chịu lỗi để một cái hỏng không làm trắng
  // cả trang.
  const [streak, achievements] = await Promise.all([
    getStreak().catch(() => null),
    getAchievements().catch(() => null),
  ]);

  return (
    <div className={`${PAGE} pt-6 pb-10`}>
      <PageHeader
        eyebrow="Hành trình của bạn"
        title="Tiến độ"
        description="Chuỗi ngày học và thành tích."
      />

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <div className="min-w-0">
          <SectionHeader title="Chuỗi ngày học" />
          {streak === null ? (
            <Notice>Không tải được chuỗi ngày học.</Notice>
          ) : (
            <StreakCard streak={streak} todayIndex={mondayIndex(today)} />
          )}
        </div>

        <div className="min-w-0">
          <SectionHeader title="Thành tích theo chủ đề" />
          {achievements === null ? (
            <Notice>Không tải được thành tích.</Notice>
          ) : achievements.length === 0 ? (
            <Notice>Chưa có thành tích nào — hãy bắt đầu một khoá học.</Notice>
          ) : (
            <ul className="space-y-2">
              {achievements.map((item, index) => (
                <AchievementRow key={item.categoryId ?? index} item={item} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function StreakCard({
  streak,
  todayIndex,
}: {
  streak: Streak;
  todayIndex: number;
}) {
  const checkedIn = streak.weekStudy?.[todayIndex] ?? false;
  return (
    <div className="rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex gap-6">
        <div>
          <p className="text-2xl font-bold text-brand">
            {streak.currentStreak}
          </p>
          <p className="text-xs text-ink-faint">ngày liên tiếp</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-ink">{streak.bestStreak}</p>
          <p className="text-xs text-ink-faint">chuỗi dài nhất</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-ink">
            {Math.round((streak.studyTime ?? 0) / 60)}
          </p>
          <p className="text-xs text-ink-faint">phút tuần này</p>
        </div>
      </div>

      <ul className="mt-4 flex gap-2" aria-label="Tuần này">
        {WEEKDAYS.map((day, index) => {
          const studied = streak.weekStudy?.[index] ?? false;
          return (
            <li key={day} className="flex-1 text-center">
              <span
                className={`mx-auto flex size-8 items-center justify-center rounded-full text-xs font-bold ${
                  studied
                    ? 'bg-brand text-white'
                    : 'bg-surface-alt text-ink-faint'
                } ${index === todayIndex ? 'ring-2 ring-brand-300' : ''}`}
                // Màu không đứng một mình: có/chưa học đọc được bằng chữ.
                aria-label={`${day}${
                  index === todayIndex ? ' (hôm nay)' : ''
                }: ${studied ? 'đã học' : 'chưa học'}`}
              >
                {day}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-sm text-ink-muted">
        {checkedIn ? (
          <span className="font-semibold text-emerald-700">
            Hôm nay bạn đã có mặt!
          </span>
        ) : (
          'Hoàn thành ít nhất một bài học để duy trì chuỗi. Bỏ lỡ một ngày, chuỗi sẽ thiết lập lại.'
        )}
      </p>
    </div>
  );
}

function AchievementRow({ item }: { item: Achievement }) {
  const total = item.totalKeypoints ?? 0;
  const done = item.completedKeypoints ?? 0;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const courses = item.courses ?? [];
  const badges = courses.filter((course) => course.isCompleted).length;
  return (
    <li className="rounded-xl border border-hairline bg-surface p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-ink">
          {text(item.categoryTitle) || 'Chủ đề'}
        </span>
        <span className="shrink-0 text-sm text-ink-faint">
          {done}/{total} keypoint
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-100"
        role="progressbar"
        aria-label={`Tiến độ chủ đề ${text(item.categoryTitle)}`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${percent}%` }}
        />
      </div>
      {courses.length > 0 ? (
        <p className="mt-2 text-xs text-ink-muted">
          {badges}/{courses.length} huy hiệu khoá học
        </p>
      ) : null}
    </li>
  );
}
