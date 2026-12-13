'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { buttonClass, PAGE } from '@/components/ui-classes';
import {
  saveExamAnswers,
  startExamAttempt,
  submitExamAttempt,
} from '@/lib/actions/exam';
import {
  isAnswered,
  isPartial,
  type ExamAnswer,
  type ExamAttempt,
  type ExamMode,
  type ExamPaper,
  type ExamQuestion,
} from '@/lib/exam';

type AnswerMap = Record<number, ExamAnswer>;
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const SAVE_DELAY_MS = 1200;

function toMap(answers: ExamAnswer[]): AnswerMap {
  const map: AnswerMap = {};
  for (const a of answers) map[a.order] = a;
  return map;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Màn làm đề: chọn chế độ, làm bài (tự lưu nháp), xác nhận và nộp. */
export function ExamRunner({ paper }: { paper: ExamPaper }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [starting, setStarting] = useState<ExamMode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [now, setNow] = useState<number | null>(null);

  // Bản mới nhất cho các callback bất đồng bộ (hết giờ, lưu nháp) đọc.
  const answersRef = useRef<AnswerMap>({});
  const dirtyRef = useRef(false);
  const submittedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const attemptId = attempt?.attemptId ?? null;

  const flush = useCallback(async () => {
    if (!attemptId || !dirtyRef.current) return;
    dirtyRef.current = false;
    setSaveState('saving');
    const result = await saveExamAnswers(
      attemptId,
      Object.values(answersRef.current),
    );
    if (result.ok) {
      setSaveState('saved');
    } else {
      dirtyRef.current = true; // thử lại ở lần đổi/lưu kế tiếp
      setSaveState('error');
    }
  }, [attemptId]);

  const submit = useCallback(async () => {
    if (!attemptId || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirming(false);
    setError(null);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const result = await submitExamAttempt(
      attemptId,
      Object.values(answersRef.current),
    );
    if (result.ok) {
      router.push(`/luyen-de/ket-qua/${attemptId}`);
    } else {
      submittedRef.current = false;
      setSubmitting(false);
      setError(result.error);
    }
  }, [attemptId, router]);

  async function start(mode: ExamMode) {
    setStarting(mode);
    setError(null);
    const result = await startExamAttempt(paper.id, mode);
    setStarting(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const map = toMap(result.data.answers ?? []);
    answersRef.current = map;
    setAnswers(map);
    setAttempt(result.data);
  }

  function update(order: number, next: ExamAnswer) {
    const map = { ...answersRef.current, [order]: next };
    answersRef.current = map;
    setAnswers(map);
    dirtyRef.current = true;
    setSaveState('idle');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }

  // Đồng hồ: chỉ khi có `deadline` (thi thử).
  const deadline = attempt?.deadline ? new Date(attempt.deadline).getTime() : null;
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline]);

  // Hết giờ: tự nộp đúng một lần.
  const expired = deadline !== null && now !== null && now >= deadline;
  useEffect(() => {
    if (expired) void submit();
  }, [expired, submit]);

  // Rời trang: lưu nốt phần chưa lưu.
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  if (!attempt) {
    return (
      <div className={`${PAGE} pt-6 pb-10`}>
        <Link href="/luyen-de" className="text-sm font-semibold text-brand-700 hover:underline">
          ← Danh sách đề
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-brand-900">{paper.title}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Năm {paper.year} · Mã đề {paper.code} · {paper.questions.length} câu ·{' '}
          {paper.durationMinutes} phút
        </p>
        <div className="mt-6 grid max-w-3xl gap-4 sm:grid-cols-2">
          <ModeCard
            title={`Thi thử ${paper.durationMinutes} phút`}
            body="Có đồng hồ đếm ngược theo giờ máy chủ. Hết giờ hệ thống tự nộp bài."
            action="Bắt đầu thi thử"
            busy={starting === 'exam'}
            disabled={starting !== null}
            onClick={() => start('exam')}
            primary
          />
          <ModeCard
            title="Luyện tập"
            body="Không giới hạn thời gian. Làm thong thả rồi nộp để xem lời giải."
            action="Bắt đầu luyện tập"
            busy={starting === 'practice'}
            disabled={starting !== null}
            onClick={() => start('practice')}
          />
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Nếu bạn đang làm dở đề này, hệ thống sẽ tiếp tục lượt đó (giữ nguyên
          chế độ và đáp án đã lưu).
        </p>
        {error ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const unanswered = paper.questions.filter(
    (q) => !isAnswered(q, answers[q.order]),
  );
  const mcq = paper.questions.filter((q) => q.type === 'mcq');
  const tf = paper.questions.filter((q) => q.type === 'true_false');
  const remaining = deadline !== null && now !== null ? deadline - now : null;
  const low = remaining !== null && remaining <= 5 * 60_000;

  return (
    <div className={`${PAGE} pt-4 pb-10`}>
      <div className="sticky top-16 z-20 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline bg-surface/95 px-4 py-2 backdrop-blur md:-mx-8 md:px-8">
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold text-brand-900">{paper.title}</div>
          <div className="text-xs text-ink-muted">
            {attempt.mode === 'exam' ? 'Thi thử' : 'Luyện tập'} ·{' '}
            {paper.questions.length - unanswered.length}/
            {paper.questions.length} câu đã làm ·{' '}
            <span aria-live="polite">
              {saveState === 'saving'
                ? 'Đang lưu…'
                : saveState === 'saved'
                  ? 'Đã lưu nháp'
                  : saveState === 'error'
                    ? 'Chưa lưu được, sẽ thử lại'
                    : ''}
            </span>
          </div>
        </div>
        {remaining !== null ? (
          <div
            role="timer"
            aria-label="Thời gian còn lại"
            className={`rounded-xl px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${
              low ? 'bg-red-100 text-red-700' : 'bg-brand-50 text-brand-900'
            }`}
          >
            {clock(remaining)}
          </div>
        ) : null}
        <button
          type="button"
          className={buttonClass.primary}
          disabled={submitting}
          onClick={() => setConfirming(true)}
        >
          {submitting ? 'Đang nộp…' : 'Nộp bài'}
        </button>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_16rem]">
        <div className="min-w-0 space-y-8">
          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : null}
          <Part title="Phần I · Trắc nghiệm">
            {mcq.map((q) => (
              <McqCard
                key={q.order}
                question={q}
                answer={answers[q.order]}
                disabled={submitting}
                onChange={(a) => update(q.order, a)}
              />
            ))}
          </Part>
          <Part title="Phần II · Đúng/Sai">
            {tf.map((q) => (
              <TrueFalseCard
                key={q.order}
                question={q}
                answer={answers[q.order]}
                disabled={submitting}
                onChange={(a) => update(q.order, a)}
              />
            ))}
          </Part>
        </div>

        <aside className="lg:sticky lg:top-36 lg:self-start">
          <div className="rounded-2xl border border-hairline bg-surface p-4">
            <h2 className="text-sm font-bold text-brand-900">Danh sách câu</h2>
            <NavGrid label="Phần I" questions={mcq} answers={answers} />
            <NavGrid label="Phần II" questions={tf} answers={answers} />
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
              <Legend cls="bg-brand text-white" label="Đã làm" />
              <Legend cls="bg-brand-100 text-brand-900" label="Làm dở" />
              <Legend cls="border border-hairline bg-surface" label="Chưa làm" />
            </div>
          </div>
        </aside>
      </div>

      {confirming ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-confirm-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-xl">
            <h2 id="exam-confirm-title" className="text-lg font-bold text-brand-900">
              Nộp bài?
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              {unanswered.length > 0
                ? `Bạn còn ${unanswered.length} câu chưa làm xong. Câu bỏ trống tính 0 điểm.`
                : 'Bạn đã làm hết các câu.'}{' '}
              Nộp rồi sẽ không sửa được.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className={buttonClass.secondary}
                onClick={() => setConfirming(false)}
              >
                Làm tiếp
              </button>
              <button
                type="button"
                className={buttonClass.primary}
                onClick={() => void submit()}
              >
                Nộp bài
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {submitting && expired ? (
        <p className="mt-4 text-center text-sm font-semibold text-red-700">
          Hết giờ, đang nộp bài…
        </p>
      ) : null}
    </div>
  );
}

function ModeCard({
  title,
  body,
  action,
  busy,
  disabled,
  onClick,
  primary,
}: {
  title: string;
  body: string;
  action: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-5">
      <h2 className="font-bold text-brand-900">{title}</h2>
      <p className="mt-1 flex-1 text-sm text-ink-muted">{body}</p>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${primary ? buttonClass.primary : buttonClass.secondary} mt-4`}
      >
        {busy ? 'Đang bắt đầu…' : action}
      </button>
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-bold tracking-wide text-brand-900 uppercase">
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-block size-3 rounded ${cls}`} />
      {label}
    </span>
  );
}

function NavGrid({
  label,
  questions,
  answers,
}: {
  label: string;
  questions: ExamQuestion[];
  answers: AnswerMap;
}) {
  if (questions.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="mb-1 text-xs font-semibold text-ink-muted">{label}</div>
      <div className="grid grid-cols-6 gap-1.5">
        {questions.map((q) => {
          const a = answers[q.order];
          const cls = isAnswered(q, a)
            ? 'bg-brand text-white'
            : isPartial(q, a)
              ? 'bg-brand-100 text-brand-900'
              : 'border border-hairline bg-surface text-ink-muted';
          return (
            <a
              key={q.order}
              href={`#q-${q.order}`}
              aria-label={`Câu ${q.number} ${label}`}
              className={`flex h-8 items-center justify-center rounded-lg text-xs font-bold ${cls}`}
            >
              {q.number}
            </a>
          );
        })}
      </div>
    </div>
  );
}

function CardShell({
  question,
  children,
}: {
  question: ExamQuestion;
  children: React.ReactNode;
}) {
  return (
    <article
      id={`q-${question.order}`}
      className="scroll-mt-40 rounded-2xl border border-hairline bg-surface p-5"
    >
      <h3 className="font-bold text-brand-900">Câu {question.number}</h3>
      {question.passage ? (
        <blockquote className="mt-3 border-l-4 border-brand-200 bg-brand-50 p-3 text-sm whitespace-pre-line">
          {question.passage}
          {question.passageSource ? (
            <footer className="mt-1 text-xs text-ink-muted">
              — {question.passageSource}
            </footer>
          ) : null}
        </blockquote>
      ) : null}
      <p className="mt-3 whitespace-pre-line">{question.stem}</p>
      {children}
    </article>
  );
}

function McqCard({
  question,
  answer,
  disabled,
  onChange,
}: {
  question: ExamQuestion;
  answer: ExamAnswer | undefined;
  disabled: boolean;
  onChange: (a: ExamAnswer) => void;
}) {
  return (
    <CardShell question={question}>
      <div
        role="radiogroup"
        aria-label={`Câu ${question.number}`}
        className="mt-3 space-y-2"
      >
        {(question.options ?? []).map((o) => {
          const checked = answer?.choice === o.key;
          return (
            <label
              key={o.key}
              className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-2 text-sm transition ${
                checked
                  ? 'border-brand bg-brand-50'
                  : 'border-hairline hover:bg-brand-50/50'
              }`}
            >
              <input
                type="radio"
                name={`q-${question.order}`}
                className="mt-0.5 accent-brand"
                checked={checked}
                disabled={disabled}
                onChange={() => onChange({ order: question.order, choice: o.key })}
              />
              <span className="font-bold">{o.key}.</span>
              <span className="flex-1">{o.text}</span>
            </label>
          );
        })}
      </div>
    </CardShell>
  );
}

function TrueFalseCard({
  question,
  answer,
  disabled,
  onChange,
}: {
  question: ExamQuestion;
  answer: ExamAnswer | undefined;
  disabled: boolean;
  onChange: (a: ExamAnswer) => void;
}) {
  const current = answer?.statements ?? {};
  const pick = (key: string, value: boolean) =>
    onChange({
      order: question.order,
      statements: { ...current, [key]: value },
    });
  const seg = (active: boolean) =>
    `px-4 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${
      active ? 'bg-brand text-white' : 'bg-surface text-brand-900 hover:bg-brand-50'
    }`;
  return (
    <CardShell question={question}>
      <ul className="mt-3 space-y-2">
        {(question.statements ?? []).map((s) => {
          const value = current[s.key];
          return (
            <li
              key={s.key}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-hairline px-3 py-2 text-sm"
            >
              <span className="font-bold">{s.key})</span>
              <span className="min-w-0 flex-1 basis-48">{s.text}</span>
              <div
                role="group"
                aria-label={`Ý ${s.key}`}
                className="inline-flex overflow-hidden rounded-lg border border-brand-200"
              >
                <button
                  type="button"
                  aria-pressed={value === true}
                  disabled={disabled}
                  className={seg(value === true)}
                  onClick={() => pick(s.key, true)}
                >
                  Đúng
                </button>
                <button
                  type="button"
                  aria-pressed={value === false}
                  disabled={disabled}
                  className={`${seg(value === false)} border-l border-brand-200`}
                  onClick={() => pick(s.key, false)}
                >
                  Sai
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </CardShell>
  );
}
