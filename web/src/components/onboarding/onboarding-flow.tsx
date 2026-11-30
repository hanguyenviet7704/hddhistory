'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import { GoogleSignInButton } from '@/components/google-sign-in-button';
import {
  StudyThemePicker,
  type StudyThemeOption,
} from '@/components/study-theme-picker';
import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  branchOptions,
  desireOptions,
  problemOptions,
  text,
  vi,
  type OnboardingConfig,
  type RecommendedCourse,
  type Taxonomy,
} from '@/lib/onboarding';
import {
  finishOnboarding,
  saveProfile,
  startGuestSession,
  submitAnswers,
} from '@/lib/onboarding-actions';

type Step =
  | 'intro'
  | 'name'
  | 'age'
  | 'branch'
  | 'problem'
  | 'desire'
  | 'how'
  | 'result'
  | 'theme';

const ORDER: Step[] = [
  'intro',
  'name',
  'age',
  'branch',
  'problem',
  'desire',
  'how',
  'result',
  'theme',
];

const DEFAULT_AGES = [
  { key: 'teen', label: 'Dưới 18' },
  { key: 'young', label: '18-24' },
  { key: 'adult', label: '25-34' },
  { key: 'mature', label: '35+' },
];

const DEFAULT_HOW = [
  ['Hiểu', 'Bài học siêu ngắn, vừa với lịch của bạn'],
  ['Thử', 'Luyện tập cùng AI ngay sau khi học'],
  ['Ôn', 'HDDhistory nhắc lại trước khi bạn kịp quên'],
  ['Dùng', 'Hướng dẫn mang bài học vào việc thật mỗi ngày'],
];

function Heading({ prefix, highlight }: { prefix: string; highlight?: string }) {
  return (
    <h2 className="text-xl font-bold text-brand-900">
      {prefix} {highlight ? <span className="text-brand">{highlight}</span> : null}
    </h2>
  );
}

function Choice({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`w-full rounded-xl border px-4 py-3 text-left font-medium transition ${
        selected
          ? 'border-brand bg-brand-50 text-brand-900 ring-2 ring-brand/30'
          : 'border-hairline bg-surface text-ink hover:border-brand-200'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Các bước làm quen, theo `onboard_v2` của app: giới thiệu → tên → tuổi →
 * lĩnh vực → vấn đề → mong muốn → HDDhistory giúp gì → khoá học gợi ý. Bỏ bước
 * nhắc học (web không gửi thông báo đẩy).
 *
 * Phiên khách được mở ngầm ngay khi rời màn giới thiệu; mọi action phía sau
 * cũng tự mở nếu lần đầu hỏng, nên người học không bao giờ thấy bước "tạo tài
 * khoản".
 */
export function OnboardingFlow({
  config,
  taxonomy,
  initialName,
  themes = [],
  themeKey = 'default',
}: {
  config: OnboardingConfig | null;
  taxonomy: Taxonomy;
  initialName: string;
  /** Bước cuối "Cá nhân hoá giao diện"; rỗng thì bỏ bước này. */
  themes?: StudyThemeOption[];
  themeKey?: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState('/');
  const [step, setStep] = useState<Step>('intro');
  const [name, setName] = useState(initialName);
  const [ageKey, setAgeKey] = useState<string | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [packages, setPackages] = useState<string[]>([]);
  const [desire, setDesire] = useState<string | null>(null);
  const [courses, setCourses] = useState<RecommendedCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ages = useMemo(() => {
    const fromConfig = [...(config?.age?.options ?? [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((o) => ({ key: o.key, label: vi(o.label, o.key) }));
    return fromConfig.length ? fromConfig : DEFAULT_AGES;
  }, [config]);
  const branchList = useMemo(
    () => branchOptions(taxonomy, config),
    [taxonomy, config],
  );
  const usingTaxonomy = taxonomy.branches.length > 0;
  // Chọn tối đa theo config chỉ áp cho danh sách lộ trình dự phòng; câu 1 của
  // taxonomy không giới hạn, như app.
  const maxBranches = usingTaxonomy
    ? Infinity
    : (config?.paths?.maxSelect ?? Infinity);
  const problems = useMemo(
    () => problemOptions(taxonomy, branches),
    [taxonomy, branches],
  );
  const desires = useMemo(
    () => desireOptions(taxonomy, packages),
    [taxonomy, packages],
  );

  const displayName = name.trim() || 'Bạn';

  /** Bước kế tiếp, bỏ qua câu hỏi không có lựa chọn nào. */
  function next(from: Step): Step {
    let i = ORDER.indexOf(from) + 1;
    while (i < ORDER.length) {
      const s = ORDER[i];
      if (s === 'branch' && !branchList.length) i++;
      else if (s === 'problem' && !problems.length) i++;
      else if (s === 'desire' && !desires.length) i++;
      else return s;
    }
    return 'result';
  }

  function previous(from: Step): Step {
    let i = ORDER.indexOf(from) - 1;
    while (i > 0) {
      const s = ORDER[i];
      if (s === 'branch' && !branchList.length) i--;
      else if (s === 'problem' && !problems.length) i--;
      else if (s === 'desire' && !desires.length) i--;
      else return s;
    }
    return 'intro';
  }

  function go(to: Step) {
    setError(null);
    setStep(to);
  }

  function toggleBranch(code: string) {
    setBranches((cur) => {
      if (cur.includes(code)) return cur.filter((c) => c !== code);
      if (cur.length >= maxBranches) return cur;
      return [...cur, code];
    });
    // Đổi câu 1 thì câu 2/3 cũ hết giá trị.
    setPackages([]);
    setDesire(null);
  }

  function togglePackage(code: string) {
    setPackages((cur) =>
      cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code],
    );
    setDesire(null);
  }

  function leaveIntro() {
    // Không chờ: phiên khách mở nền trong lúc người học gõ tên.
    void startGuestSession();
    go('name');
  }

  function submitAge() {
    const label = ages.find((a) => a.key === ageKey)?.label ?? '';
    // Lưu hồ sơ chạy nền như app; lỗi không chặn câu hỏi tiếp.
    void saveProfile(name, label);
    go(next('age'));
  }

  function loadRecommendations() {
    setCourses(null);
    setError(null);
    setStep('result');
    startTransition(async () => {
      const res = await submitAnswers({
        branchCodes: branches,
        packageCodes: packages,
        desireCode: desire,
        ageKey,
      });
      if (res.ok) setCourses(res.data);
      else {
        setCourses([]);
        setError(res.error);
      }
    });
  }

  function finish(courseId: string | null) {
    startTransition(async () => {
      const res = await finishOnboarding(name, courseId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const href = courseId ? `/khoa-hoc/${courseId}` : '/';
      if (themes.length) {
        setTarget(href);
        setStep('theme');
        return;
      }
      enter(href);
    });
  }

  function enter(href: string) {
    router.replace(href);
    router.refresh();
  }

  const visible = ORDER.filter(
    (s) =>
      s !== 'intro' &&
      !(s === 'branch' && !branchList.length) &&
      !(s === 'problem' && !problems.length && step !== 'problem') &&
      !(s === 'desire' && !desires.length && step !== 'desire'),
  );
  const progress =
    step === 'intro' ? 0 : (visible.indexOf(step) + 1) / visible.length;

  const back =
    step !== 'intro' && step !== 'result' && step !== 'theme' ? (
      <button
        type="button"
        onClick={() => go(previous(step))}
        className={buttonClass.ghost}
      >
        ← Quay lại
      </button>
    ) : null;

  return (
    <div className="space-y-5">
      {step !== 'intro' ? (
        <div className="flex items-center gap-3">
          {back}
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>
      ) : null}

      {step === 'intro' ? (
        <div className="space-y-4 text-center">
          <Heading prefix="Chào mừng đến với" highlight="HDDhistory" />
          <p className="text-ink-muted">
            Nâng cấp hiểu biết lịch sử với 5 phút mỗi ngày.
          </p>
          <button
            type="button"
            onClick={leaveIntro}
            className={`${buttonClass.primary} w-full`}
          >
            Bắt đầu
          </button>
          <GoogleSignInButton />
          <p className="text-sm text-ink-muted">
            Đã có tài khoản?{' '}
            <Link href="/dang-nhap" className="font-semibold text-brand-700 hover:underline">
              Đăng nhập
            </Link>
          </p>
        </div>
      ) : null}

      {step === 'name' ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) go('age');
          }}
        >
          <Heading prefix="Đầu tiên, mình nên" highlight="gọi bạn là gì?" />
          <p className="text-sm text-ink-muted">
            Để hành trình này thật sự là của bạn
          </p>
          <input
            autoFocus
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên của bạn"
            aria-label="Tên của bạn"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className={`${buttonClass.primary} w-full`}
          >
            Tiếp tục
          </button>
        </form>
      ) : null}

      {step === 'age' ? (
        <div className="space-y-4">
          <Heading
            prefix={
              vi(config?.age?.headingTemplate, '{name} ơi, bạn bao nhiêu tuổi?')
                .replace('{name}', displayName)
            }
          />
          <p className="text-sm text-ink-muted">
            Bài học sẽ được gợi ý phù hợp
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ages.map((a) => (
              <Choice
                key={a.key}
                selected={ageKey === a.key}
                onClick={() => setAgeKey(a.key)}
              >
                {a.label}
              </Choice>
            ))}
          </div>
          <button
            type="button"
            disabled={!ageKey}
            onClick={submitAge}
            className={`${buttonClass.primary} w-full`}
          >
            Tiếp tục
          </button>
        </div>
      ) : null}

      {step === 'branch' ? (
        <div className="space-y-4">
          <Heading
            prefix={
              usingTaxonomy
                ? `${displayName} muốn`
                : vi(config?.paths?.heading, 'Chọn lộ trình của bạn')
            }
            highlight={usingTaxonomy ? 'cải thiện điều gì?' : undefined}
          />
          <p className="text-sm text-ink-muted">
            {usingTaxonomy
              ? 'Chọn tất cả những điều đúng với bạn.'
              : vi(config?.paths?.helper, 'Chọn tất cả những điều đúng với bạn.')}
          </p>
          <div className="space-y-2">
            {branchList.map((b) => (
              <Choice
                key={b.code}
                selected={branches.includes(b.code)}
                onClick={() => toggleBranch(b.code)}
              >
                {b.label}
              </Choice>
            ))}
          </div>
          <button
            type="button"
            disabled={!branches.length}
            onClick={() => go(next('branch'))}
            className={`${buttonClass.primary} w-full`}
          >
            Tiếp tục
          </button>
        </div>
      ) : null}

      {step === 'problem' ? (
        <div className="space-y-4">
          <Heading prefix="Bạn thấy mình" highlight="ở đâu trong đây?" />
          <p className="text-sm text-ink-muted">
            Chọn tất cả những điều đúng với bạn.
          </p>
          <div className="space-y-2">
            {problems.map((p) => (
              <Choice
                key={p.code}
                selected={packages.includes(p.code)}
                onClick={() => togglePackage(p.code)}
              >
                {vi(p.problemLabel, p.code)}
              </Choice>
            ))}
          </div>
          <button
            type="button"
            disabled={!packages.length}
            onClick={() => go(next('problem'))}
            className={`${buttonClass.primary} w-full`}
          >
            Tiếp tục
          </button>
        </div>
      ) : null}

      {step === 'desire' ? (
        <div className="space-y-4">
          <Heading
            prefix={vi(
              config?.desire?.heading,
              'Nếu chỉ được thay đổi một thứ trong 10 ngày tới,',
            )}
            highlight={vi(config?.desire?.headingHighlight, 'bạn chọn gì?')}
          />
          <p className="text-sm text-ink-muted">
            {vi(config?.desire?.helper, 'Chọn một điều quan trọng nhất với bạn.')}
          </p>
          <div className="space-y-2">
            {desires.map((p) => (
              <Choice
                key={p.code}
                selected={desire === p.code}
                onClick={() => setDesire(p.code)}
              >
                {vi(p.desireLabel, p.code)}
              </Choice>
            ))}
          </div>
          <button
            type="button"
            disabled={!desire}
            onClick={() => go('how')}
            className={`${buttonClass.primary} w-full`}
          >
            Tiếp tục
          </button>
        </div>
      ) : null}

      {step === 'how' ? (
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
            {vi(config?.how?.eyebrow, 'HDDhistory giúp bạn thế nào')}
          </p>
          <Heading
            prefix={vi(config?.how?.heading, 'Không dừng ở biết')}
            highlight={vi(config?.how?.headingHighlight, 'Mà phải ứng dụng được')}
          />
          <ol className="space-y-2">
            {(config?.how?.steps?.length
              ? config.how.steps.map((s, i) => [
                  vi(s.title, DEFAULT_HOW[i]?.[0] ?? ''),
                  vi(s.body, DEFAULT_HOW[i]?.[1] ?? ''),
                ])
              : DEFAULT_HOW
            ).map(([title, body], i) => (
              <li
                key={i}
                className="flex gap-3 rounded-xl border border-hairline bg-surface p-3"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold text-brand-900">{title}</span>
                  <span className="text-sm text-ink-muted">{body}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-ink-muted">
            {vi(
              config?.how?.footer,
              'HDDhistory đi cùng bạn ở từng bước, từ bài học đầu tiên đến thói quen bạn giữ được mỗi ngày.',
            )}
          </p>
          <button
            type="button"
            onClick={loadRecommendations}
            className={`${buttonClass.primary} w-full`}
          >
            {vi(config?.how?.ctaLabel, 'Bắt đầu thôi')}
          </button>
        </div>
      ) : null}

      {step === 'result' ? (
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
            Dựa trên câu trả lời của bạn
          </p>
          <Heading prefix="Lựa chọn" highlight="khoá học đầu tiên" />

          {courses === null ? (
            <div className="space-y-2" aria-busy>
              <p className="text-sm text-ink-muted">
                Đang đề xuất khoá học dành cho bạn…
              </p>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-brand-100" />
              ))}
            </div>
          ) : courses.length ? (
            <ul className="space-y-2">
              {courses.map((c, i) => (
                <li key={c._id}>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => finish(c._id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-hairline bg-surface p-3 text-left transition hover:border-brand disabled:opacity-60"
                  >
                    {c.image ? (
                      // Ảnh khoá học từ CDN của API.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.image}
                        alt=""
                        className="size-16 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="size-16 shrink-0 rounded-lg bg-brand-100" />
                    )}
                    <span className="min-w-0 flex-1">
                      {i === 0 ? (
                        <span className="text-xs font-semibold text-brand-700">
                          Phù hợp nhất
                        </span>
                      ) : null}
                      <span className="block font-semibold break-words text-brand-900">
                        {text(c.title, 'Khóa học được đề xuất')}
                      </span>
                      {c.numberOfLesson ? (
                        <span className="text-xs text-ink-muted">
                          {c.numberOfLesson} bài học
                        </span>
                      ) : null}
                    </span>
                    <span className="text-sm font-semibold text-brand">Chọn</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-hairline bg-surface p-4">
              <p className="font-semibold text-brand-900">
                Chưa tải được khóa học phù hợp
              </p>
              <p className="text-sm text-ink-muted">
                Thử lại hoặc xem toàn bộ danh mục khóa học.
              </p>
              <button
                type="button"
                onClick={loadRecommendations}
                className={`${buttonClass.secondary} mt-3`}
              >
                Thử lại
              </button>
            </div>
          )}

          {error ? <p className="text-sm text-red-700">{error}</p> : null}

          <button
            type="button"
            disabled={pending && courses !== null}
            onClick={() => finish(null)}
            className={`${buttonClass.ghost} w-full`}
          >
            Tôi sẽ tự khám phá
          </button>
        </div>
      ) : null}
      {step === 'theme' ? (
        <div className="space-y-4">
          <Heading prefix="Cá nhân hoá" highlight="giao diện" />
          <p className="text-sm text-ink-muted">
            Chọn giao diện cho toàn bộ ứng dụng
          </p>
          <StudyThemePicker
            themes={themes}
            selectedKey={themeKey}
            onSaved={() => enter(target)}
          />
          <p className="text-xs text-ink-muted">
            Bạn có thể đổi lại sau trong Cài đặt
          </p>
          <button
            type="button"
            onClick={() => enter(target)}
            className={`${buttonClass.primary} w-full`}
          >
            Bắt đầu khám phá
          </button>
        </div>
      ) : null}
    </div>
  );
}
