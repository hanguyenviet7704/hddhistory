'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';

import { LessonQuestion, type LessonCheck } from '@/components/practice/lesson-question';
import { buttonClass } from '@/components/ui-classes';
import { saveExerciseProgress } from '@/lib/actions/practice';
import { finishRoleplay, getRoleplayFeedback, type KeypointPoint } from '@/lib/actions/roleplay';
import { splitFeedback } from '@/lib/ai-feedback-parse';
import type { MultiLang } from '@/lib/content';
import { mlText } from '@/lib/practice-scoring';
import type { Roleplay, RoleplayContent } from '@/lib/roleplay';

type Stage = 'intro' | 'play' | 'complete' | 'feedback';

interface Tally {
  keypointId: string;
  title: string;
  description: string;
  score: number;
  max: number;
}

/** Giới thiệu → hội thoại → "Rất tốt!" → kết quả & nhận xét, đều trong trang. */
export function RoleplayView({ roleplay }: { roleplay: Roleplay }) {
  const [stage, setStage] = useState<Stage>('intro');
  const [shown, setShown] = useState(1);
  const [answered, setAnswered] = useState<Set<number>>(new Set());
  const [tallies, setTallies] = useState<Record<string, Tally>>({});
  const roadmap = roleplay.courseId
    ? `/khoa-hoc/${encodeURIComponent(roleplay.courseId)}`
    : '/';

  const contents = roleplay.contents;
  const visible = contents.slice(0, shown);
  const last = visible[visible.length - 1];
  const waiting = last?.type === 'exercise' && !answered.has(last.id);
  const finished = shown >= contents.length && !waiting;

  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [shown, answered]);

  function record(content: Extract<RoleplayContent, { type: 'exercise' }>, check: LessonCheck) {
    const q = content.question;
    const key = q.keypointId || 'roleplay';
    const max = q.maxScore || 1;
    const score = check.progress.score || (check.isCorrect || check.neutral ? max : 0);
    setTallies((all) => {
      const t = all[key] ?? {
        keypointId: q.keypointId,
        title: mlText(q.keypointTitle) || mlText(roleplay.title),
        description: mlText(q.keypointDescription),
        score: 0,
        max: 0,
      };
      return { ...all, [key]: { ...t, score: t.score + Math.min(score, max), max: t.max + max } };
    });
    if (roleplay.lessonId && q.keypointId && check.progress.exerciseId) {
      void saveExerciseProgress({
        courseId: roleplay.courseId,
        lessonId: roleplay.lessonId,
        keypointId: q.keypointId,
        exercise: check.progress,
      });
    }
  }

  function points(): KeypointPoint[] {
    return Object.values(tallies).map((t) => ({
      keypointId: t.keypointId,
      title: t.title,
      description: t.description,
      point: t.max ? Math.round((t.score / t.max) * 100) : 0,
    }));
  }

  if (contents.length === 0) {
    return (
      <p className="rounded-xl border border-hairline bg-surface p-4 text-sm text-ink-muted">
        Tình huống này chưa có nội dung.
      </p>
    );
  }

  if (stage === 'intro') {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-brand-900 lg:aspect-video">
          {roleplay.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={roleplay.image} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-6xl" aria-hidden>🎭</span>
          )}
        </div>
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-wide text-brand-700">TÌNH HUỐNG</p>
          {roleplay.estimateMinutes ? (
            <p className="text-sm text-ink-muted">Khoảng {roleplay.estimateMinutes} phút</p>
          ) : null}
          {roleplay.missions.length ? (
            <div>
              <h2 className="font-semibold text-ink">Nhiệm vụ</h2>
              <ol className="mt-2 space-y-2">
                {roleplay.missions.map((m, i) => (
                  <li key={i} className="flex gap-2 text-sm text-ink">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                      {i + 1}
                    </span>
                    <span className="min-w-0">{mlText(m)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          <button type="button" className={buttonClass.primary} onClick={() => setStage('play')}>
            Bắt đầu cuộc hội thoại
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'complete') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-hairline bg-surface p-8 text-center">
        <p className="text-4xl" aria-hidden>🎉</p>
        <h2 className="mt-3 text-2xl font-semibold text-ink">Rất tốt!</h2>
        <button type="button" className={`${buttonClass.primary} mt-6`} onClick={() => setStage('feedback')}>
          Xem kết quả của tôi
        </button>
      </div>
    );
  }

  if (stage === 'feedback') {
    return <RoleplayFeedback roleplay={roleplay} points={points()} roadmap={roadmap} />;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <ol className="space-y-4">
        {visible.map((c) => (
          <li key={c.id}>
            {c.type === 'exercise' ? (
              <div
                className={`rounded-2xl border border-brand-200 bg-surface p-4 ${
                  answered.has(c.id) ? 'pointer-events-none opacity-80 [&_button.bg-brand]:hidden' : ''
                }`}
                inert={answered.has(c.id)}
              >
                <LessonQuestion
                  question={c.question}
                  nextLabel="Tiếp tục"
                  onChecked={(check) => record(c, check)}
                  onNext={() => {
                    setAnswered((s) => new Set(s).add(c.id));
                    setShown((n) => Math.min(n + 1, contents.length));
                  }}
                />
              </div>
            ) : (
              <RoleplayLine content={c} />
            )}
          </li>
        ))}
      </ol>
      <div ref={endRef} className="mt-6 flex justify-end">
        {finished ? (
          <button type="button" className={buttonClass.primary} onClick={() => setStage('complete')}>
            Hoàn thành
          </button>
        ) : !waiting ? (
          <button type="button" className={buttonClass.primary} onClick={() => setShown((n) => n + 1)}>
            Tiếp tục
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AudioButton({ audio }: { audio: MultiLang }) {
  const url = mlText(audio);
  if (!url) return null;
  return (
    <button
      type="button"
      onClick={() => void new Audio(url).play().catch(() => null)}
      className="ml-2 align-middle text-brand-700 hover:text-brand-900"
      aria-label="Nghe"
    >
      🔊
    </button>
  );
}

function RoleplayLine({ content }: { content: Exclude<RoleplayContent, { type: 'exercise' }> }) {
  if (content.type === 'transition') {
    return (
      <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-brand-700">
        {content.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={content.icon} alt="" className="size-5" />
        ) : null}
        {mlText(content.content)}
      </p>
    );
  }
  if (content.type === 'leading_text') {
    return (
      <p className="rounded-xl bg-brand-50 p-4 text-sm italic text-ink">
        {mlText(content.content)}
        <AudioButton audio={content.audio} />
      </p>
    );
  }
  const right = content.position === 'right';
  return (
    <div className={`flex items-end gap-2 ${right ? 'flex-row-reverse' : ''}`}>
      {content.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={content.avatarUrl} alt="" className="size-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-200 text-sm font-bold text-brand-900">
          {content.avatarName.slice(0, 1) || '?'}
        </span>
      )}
      <div className={`min-w-0 max-w-[80%] ${right ? 'text-right' : ''}`}>
        {content.avatarName ? (
          <p className="mb-1 text-xs font-semibold text-ink-muted">{content.avatarName}</p>
        ) : null}
        <p
          className={`inline-block whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-left text-sm ${
            right ? 'rounded-br-sm bg-brand text-white' : 'rounded-bl-sm border border-hairline bg-surface text-ink'
          }`}
        >
          {mlText(content.content)}
          <AudioButton audio={content.audio} />
        </p>
      </div>
    </div>
  );
}

function level(point: number): { label: string; cls: string } {
  if (point <= 50) return { label: 'Cần cải thiện', cls: 'bg-red-100 text-red-800' };
  if (point <= 84) return { label: 'Luyện thêm', cls: 'bg-brand-100 text-brand-800' };
  return { label: 'Tốt', cls: 'bg-emerald-100 text-emerald-800' };
}

function RoleplayFeedback({
  roleplay,
  points,
  roadmap,
}: {
  roleplay: Roleplay;
  points: KeypointPoint[];
  roadmap: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const [aiError, setAiError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [pending, start] = useTransition();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start(async () => {
      const fb = points.length ? await getRoleplayFeedback(points) : null;
      const review = fb?.ok ? fb.data.text : '';
      if (fb && !fb.ok) setAiError(fb.error);
      setText(review);
      // Như app: lưu kết quả cả khi không có nhận xét, đừng bắt học lại.
      if (roleplay.lessonId) {
        const saved = await finishRoleplay({ lessonId: roleplay.lessonId, points, review });
        if (!saved.ok) setSaveError(saved.error);
      }
    });
  }, [points, roleplay.lessonId]);

  const { good, improve } = splitFeedback(text ?? '');

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-hairline bg-surface p-5">
        <h2 className="text-lg font-semibold text-ink">Phân tích</h2>
        {points.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Tình huống này không có câu hỏi để chấm.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {points.map((p) => {
              const l = level(p.point);
              return (
                <li key={p.keypointId || p.title}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 font-semibold text-ink">{p.title}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${l.cls}`}>
                      {l.label}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-brand-100">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${p.point}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="rounded-2xl border border-hairline bg-surface p-5">
        <h2 className="text-lg font-semibold text-ink">Phản hồi</h2>
        {pending && text === null ? (
          <p className="mt-2 text-sm text-ink-muted" role="status">Đang phân tích…</p>
        ) : aiError ? (
          <p className="mt-2 text-sm text-ink-muted">{aiError}</p>
        ) : good.length || improve.length ? (
          <>
            {good.length ? (
              <>
                <p className="mt-3 text-sm font-semibold text-emerald-800">Điểm tốt</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-ink">{good.map((g) => <li key={g}>{g}</li>)}</ul>
              </>
            ) : null}
            {improve.length ? (
              <>
                <p className="mt-3 text-sm font-semibold text-brand-800">Điểm yếu</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-ink">{improve.map((g) => <li key={g}>{g}</li>)}</ul>
              </>
            ) : null}
          </>
        ) : text ? (
          <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{text}</p>
        ) : null}
      </section>
      <div className="lg:col-span-2">
        {saveError ? <p role="alert" className="mb-3 text-sm text-red-700">{saveError}</p> : null}
        <Link href={roadmap} className={buttonClass.primary}>
          Bắt đầu học
        </Link>
      </div>
    </div>
  );
}
