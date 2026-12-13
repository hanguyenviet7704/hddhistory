import Link from 'next/link';

import { CourseCard } from '@/components/course-card';
import { EraHero } from '@/components/eras/era-hero';
import { EraTimeline } from '@/components/eras/era-timeline';
import { InAppSurvey } from '@/components/feedback/in-app-survey';
import { HomeBannerCarousel } from '@/components/learning/home-banner';
import { HomePopupDialog } from '@/components/learning/home-popup';
import { StreakStrip } from '@/components/learning/streak-strip';
import { Notice, SectionHeader } from '@/components/section';
import { PAGE } from '@/components/ui-classes';
import { ApiError } from '@/lib/api';
import {
  getCoursesByCategory,
  getHomeBanner,
  getHomePopup,
  getMyCourses,
  getRandomQuote,
  getSuggestedCourses,
  text,
  type BannerSlide,
  type Course,
  type HomeBanner,
  type Quote,
} from '@/lib/content';
import { getEras, type Era } from '@/lib/eras';
import { getDailyWarmUpCount, getSpacedReviewSessionCount } from '@/lib/learning';
import { spacedSessionMinutes } from '@/lib/practice-scoring';
import { getStreak } from '@/lib/progress';
import { getSurveyConfig } from '@/lib/actions/feedback';
import { getSessionUser } from '@/lib/session';
import {
  getChosenStudyTheme,
  studyThemeBackground,
} from '@/lib/study-themes';

export default async function HomePage() {
  const user = await getSessionUser();

  // Mọi lời gọi độc lập — chạy song song, và mỗi cái tự chịu lỗi của mình để
  // một dải hỏng không làm trắng cả trang chủ.
  const [
    eras,
    myCourses,
    suggested,
    quote,
    streak,
    banner,
    popup,
    reviewDue,
    warmUpCount,
    survey,
    theme,
  ] = await Promise.all([
    getEras().catch(() => [] as Era[]),
    getMyCourses().then(
      (page) => page.items,
      (error) => error as ApiError,
    ),
    getSuggestedCourses().then(
      (items) => items,
      (error) => error as ApiError,
    ),
    getRandomQuote().catch(() => null),
    getStreak().catch(() => null),
    getHomeBanner().catch(() => null),
    getHomePopup().catch(() => null),
    getSpacedReviewSessionCount().catch(() => null),
    getDailyWarmUpCount().catch(() => null),
    getSurveyConfig(),
    getChosenStudyTheme().catch(() => null),
  ]);
  // Nền theo giao diện học người dùng đã chọn (ảnh hoặc dải màu), như app.
  const themeBg = studyThemeBackground(theme);

  const failure = [myCourses, suggested].find(
    (value): value is ApiError => value instanceof Error,
  );
  const mine = myCourses instanceof Error ? [] : myCourses;

  // Thời kỳ nổi bật = thời kỳ của khoá đang học gần nhất, không thì thời kỳ đầu.
  const featured =
    eras.find(
      (era) => era.categoryId && era.categoryId === mine[0]?.categoryId,
    ) ?? eras[0];
  const featuredCourseCount = featured?.categoryId
    ? await getCoursesByCategory(featured.categoryId).then(
        (page) => page.items.length,
        () => undefined,
      )
    : undefined;

  return (
    <div className={`${PAGE} pt-6`}>
      {themeBg ? (
        <div
          className="relative overflow-hidden rounded-2xl px-5 py-8 md:px-8 md:py-10"
          style={{ background: themeBg }}
        >
          {/* Lớp tối giữ chữ đọc được trên mọi ảnh nền. */}
          <div aria-hidden className="absolute inset-0 bg-black/45" />
          <div className="relative">
            <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
              Xin chào{user?.name ? `, ${user.name}` : ''}!
            </h1>
            <div className="text-white/90 [&_*]:!border-white/40 [&_*]:!text-white/90">
              <QuoteLine quote={quote} />
            </div>
          </div>
        </div>
      ) : (
        <>
          <h1 className="text-2xl font-bold tracking-tight text-brand-900 md:text-3xl">
            Xin chào{user?.name ? `, ${user.name}` : ''}!
          </h1>
          <QuoteLine quote={quote} />
        </>
      )}

      {eras.length ? (
        <section className="mt-6" aria-labelledby="timeline-title">
          <h2
            id="timeline-title"
            className="mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase"
          >
            Dòng thời gian lịch sử Việt Nam
          </h2>
          <EraTimeline eras={eras} activeSlug={featured?.slug} />
        </section>
      ) : (
        <div className="mt-6">
          <Notice>Không tải được các thời kỳ lịch sử.</Notice>
        </div>
      )}

      {popup?.visible && popup.imageUrl && popup.campaignKey ? (
        <HomePopupDialog popup={popup} />
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr] lg:gap-8">
        <div className="min-w-0">
          {featured ? (
            <EraHero
              era={featured}
              courseCount={featuredCourseCount}
              href={`/thoi-ky/${featured.slug}`}
            />
          ) : null}

          {failure ? (
            <div className="mt-6">
              <Notice>Không tải được nội dung. {failure.message}</Notice>
            </div>
          ) : null}

          <CourseSection
            title="Tiếp tục học"
            href="/thu-vien"
            courses={myCourses instanceof Error ? myCourses : mine.slice(0, 4)}
            empty="Bạn chưa bắt đầu khoá học nào."
          />
          <CourseSection
            title="Gợi ý cho bạn"
            href="/kham-pha"
            courses={suggested}
            empty="Chưa có gợi ý nào."
          />
        </div>

        <aside className="min-w-0 space-y-4" aria-label="Học hôm nay">
          {mine[0] ? <ContinueCard course={mine[0]} /> : null}
          {streak ? <StreakStrip streak={streak} /> : null}
          <ul className="grid gap-3">
            <EntryCard
              href="/on-tap"
              title="Ôn tập hôm nay"
              subtitle={
                reviewDue === null
                  ? 'Ôn lại những câu bạn sắp quên'
                  : reviewDue > 0
                    ? `${reviewDue} câu cần ôn lại · khoảng ${spacedSessionMinutes(reviewDue)} phút`
                    : 'Chưa có câu nào đến hạn ôn'
              }
              badge={reviewDue && reviewDue > 0 ? reviewDue : undefined}
              muted={reviewDue === 0}
            />
            <EntryCard
              href="/khoi-dong"
              title="Khởi động hằng ngày"
              // Chưa có câu nào nghĩa là người dùng chưa học gì để ôn lại: nói
              // thẳng điều đó thay vì mời vào một màn trống.
              subtitle={
                warmUpCount === null
                  ? 'Vài câu hỏi nhanh từ những gì bạn đã học'
                  : warmUpCount > 0
                    ? `${warmUpCount} câu hỏi nhanh · củng cố bài trước khi quên`
                    : 'Học một bài để mở phần khởi động ngày mai'
              }
              muted={warmUpCount === 0}
            />
            <EntryCard
              href="/nhap-bai"
              title="Tạo bài học từ PDF/YouTube"
              subtitle="Biến tài liệu của bạn thành một bài học"
            />
          </ul>
          <HomeBannerCarousel slides={bannerSlides(banner)} />
          {survey ? <InAppSurvey config={survey} /> : null}
        </aside>
      </div>
    </div>
  );
}

function ContinueCard({ course }: { course: Course }) {
  const total = course.numberOfLesson ?? 0;
  const done = course.numberOfLessonPassed ?? 0;
  return (
    <div className="rounded-xl border border-brand-200 bg-surface p-4">
      <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
        Tiếp tục học
      </p>
      <p className="mt-1 font-semibold text-ink">
        {text(course.title) || 'Khoá học'}
      </p>
      {total ? (
        <p className="mt-0.5 text-sm text-ink-muted">
          {done}/{total} bài học
        </p>
      ) : null}
      <Link
        href={`/khoa-hoc/${encodeURIComponent(course._id)}`}
        className="mt-3 inline-flex rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        Học tiếp →
      </Link>
    </div>
  );
}

/**
 * Slide của banner. Chỉ đọc `slides`: `imageUrl`/`linkUrl` ở gốc là bản sao
 * slide 1 server giữ cho app 1.5.0, đọc cả hai là hiện slide đầu hai lần.
 */
function bannerSlides(banner: HomeBanner | null): BannerSlide[] {
  if (!banner?.visible) return [];
  return (banner.slides ?? []).filter(
    (slide) => slide.imageUrl && slide.campaignKey,
  );
}

function EntryCard({
  href,
  title,
  subtitle,
  badge,
  muted = false,
}: {
  href: string;
  title: string;
  subtitle: string;
  badge?: number;
  muted?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={`flex h-full items-center gap-3 rounded-xl border p-4 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
          muted
            ? 'border-hairline bg-surface hover:bg-brand-50'
            : 'border-brand-200 bg-brand-100/50 hover:bg-brand-100'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-brand-900">{title}</span>
          <span className="mt-0.5 block text-sm text-ink-muted">
            {subtitle}
          </span>
        </span>
        {badge ? (
          <span className="flex min-w-7 items-center justify-center rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">
            {badge}
            <span className="sr-only"> phần đến hạn</span>
          </span>
        ) : (
          <span aria-hidden className="text-brand-700">
            →
          </span>
        )}
      </Link>
    </li>
  );
}

function QuoteLine({ quote }: { quote: Quote | null }) {
  const content = text(quote?.content);
  if (!content) return null;
  return (
    <blockquote className="mt-3 border-l-2 border-brand-200 pl-3 text-sm text-ink-muted italic">
      “{content}”
      {quote?.author ? (
        <footer className="mt-0.5 text-xs not-italic">— {quote.author}</footer>
      ) : null}
    </blockquote>
  );
}

function CourseSection({
  title,
  href,
  courses,
  empty,
}: {
  title: string;
  href: string;
  courses: Course[] | ApiError;
  empty: string;
}) {
  if (courses instanceof Error) return null;
  return (
    <section>
      <SectionHeader title={title} href={href} />
      {courses.length === 0 ? (
        <Notice>{empty}</Notice>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {courses.map((course) => (
            <CourseCard key={course._id} course={course} />
          ))}
        </div>
      )}
    </section>
  );
}
