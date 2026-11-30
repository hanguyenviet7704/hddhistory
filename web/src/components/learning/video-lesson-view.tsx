'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';

import { VideoNotes } from '@/components/learning/video-notes';
import { VideoPlayer } from '@/components/learning/video-player';
import { buttonClass } from '@/components/ui-classes';
import { completeVideoLesson } from '@/lib/actions/video-lesson';
import type { VideoNote } from '@/lib/video-lesson';

type Stage = 'intro' | 'watching' | 'done';

/** Giới thiệu → xem (video + ghi chú) → hoàn thành, đều nằm trong trang. */
export function VideoLessonView({
  scope,
  title,
  url,
  thumbnail,
  summary,
  notes,
  alreadyDone,
}: {
  scope: { courseId: string; nodeId: string; lessonId: string };
  title: string;
  url: string;
  thumbnail?: string;
  summary?: string;
  notes: VideoNote[];
  alreadyDone: boolean;
}) {
  const [stage, setStage] = useState<Stage>('intro');
  const [second, setSecond] = useState(0);
  const [seek, setSeek] = useState<{ second: number; key: number } | null>(null);
  const [completed, setCompleted] = useState(alreadyDone);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const roadmap = `/khoa-hoc/${encodeURIComponent(scope.courseId)}`;

  function complete() {
    setError('');
    start(async () => {
      const result = await completeVideoLesson(scope.lessonId);
      if (!result.ok) return setError(result.error);
      setCompleted(true);
      setStage('done');
    });
  }

  if (stage === 'intro') {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <button
          type="button"
          onClick={() => setStage('watching')}
          className="group relative block aspect-video w-full overflow-hidden rounded-2xl bg-brand-900"
          aria-label="Bắt đầu xem"
        >
          {thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail} alt="" className="h-full w-full object-cover opacity-80 transition group-hover:opacity-90" />
          ) : null}
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-white/90 text-2xl text-brand-900 shadow-lg">▶</span>
          </span>
        </button>
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-wide text-brand-700">VIDEO</p>
          <h2 className="text-xl font-semibold text-ink">{title}</h2>
          {summary ? (
            <div>
              <h3 className="text-sm font-semibold text-ink">Tóm tắt</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{summary}</p>
            </div>
          ) : null}
          <button type="button" className={buttonClass.primary} onClick={() => setStage('watching')}>
            Bắt đầu xem
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-hairline bg-surface p-8 text-center">
        <p className="text-4xl" aria-hidden>🎉</p>
        <h2 className="mt-3 text-2xl font-semibold text-ink">Hoàn thành bài học!</h2>
        <p className="mt-1 text-ink-muted">Giữ nhịp học tập của bạn.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={roadmap} className={buttonClass.primary}>Về lộ trình</Link>
          <button type="button" className={buttonClass.secondary} onClick={() => setStage('watching')}>
            Tiếp tục xem
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <VideoPlayer
          url={url}
          poster={thumbnail}
          seekTo={seek}
          onTime={setSecond}
          onEnded={() => (completed ? setStage('done') : undefined)}
        />
        <div className="flex flex-wrap items-center gap-3">
          {completed ? (
            <span className="text-sm font-semibold text-brand-700">✓ Đã hoàn thành</span>
          ) : (
            <button type="button" className={buttonClass.primary} disabled={pending} onClick={complete}>
              Đánh dấu hoàn thành
            </button>
          )}
          <Link href={roadmap} className={buttonClass.ghost}>← Quay lại</Link>
        </div>
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        {summary ? (
          <details className="rounded-2xl border border-hairline bg-surface p-4">
            <summary className="cursor-pointer font-semibold text-ink">Tóm tắt</summary>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink-muted">{summary}</p>
          </details>
        ) : null}
      </div>
      <VideoNotes
        scope={scope}
        initialNotes={notes}
        currentSecond={second}
        onSeek={(s) => setSeek({ second: s, key: Date.now() })}
      />
    </div>
  );
}
