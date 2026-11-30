'use client';

import { useEffect, useRef, useState } from 'react';

import { buttonClass } from '@/components/ui-classes';

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
const SKIP_SECONDS = 10;

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Nghe thuyết minh của phần học (LessonAudioCubit của app): phát/dừng, lùi và
 * tới 10 giây, kéo thanh thời gian, đổi tốc độ. Lỗi tải thì nói như app và
 * cho thử lại — nội dung chữ bên dưới vẫn đọc được.
 */
export function KeypointAudio({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [failed, setFailed] = useState(false);

  const audio = () => audioRef.current;

  // `<audio>` có sẵn trong HTML dựng từ máy chủ nên có thể đã tải xong (hoặc
  // lỗi) TRƯỚC khi React gắn trình nghe — `loadedmetadata`/`error` khi đó
  // không bao giờ tới. Đọc thẳng trạng thái phần tử một lần lúc gắn.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.error) {
      setFailed(true);
    } else if (el.readyState >= 1) {
      setDuration(el.duration);
    }
  }, []);

  function toggle() {
    const el = audio();
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => setFailed(true));
    } else {
      el.pause();
    }
  }

  function skip(delta: number) {
    const el = audio();
    if (!el) return;
    const end = Number.isFinite(el.duration) ? el.duration : Infinity;
    el.currentTime = Math.min(Math.max(el.currentTime + delta, 0), end);
    setTime(el.currentTime);
  }

  function retry() {
    setFailed(false);
    audio()?.load();
  }

  return (
    <section
      aria-label="Nghe thuyết minh"
      className="rounded-2xl border border-hairline bg-surface p-3 md:p-4"
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          e.currentTarget.playbackRate = speed;
        }}
        onError={() => {
          setPlaying(false);
          setFailed(true);
        }}
      />

      {failed ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Không thể phát âm thanh</p>
            <p className="text-sm text-ink-muted">
              Đã xảy ra lỗi khi tải âm thanh. Bạn có thể đọc nội dung bên dưới
              hoặc thử lại.
            </p>
          </div>
          <button type="button" className={buttonClass.secondary} onClick={retry}>
            Thử lại
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={buttonClass.ghost}
              onClick={() => skip(-SKIP_SECONDS)}
              aria-label="Lùi 10 giây"
            >
              −10s
            </button>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? 'Tạm dừng' : 'Nghe'}
              className="flex size-11 items-center justify-center rounded-full bg-brand text-lg text-white transition hover:bg-brand-700"
            >
              <span aria-hidden>{playing ? '❚❚' : '▶'}</span>
            </button>
            <button
              type="button"
              className={buttonClass.ghost}
              onClick={() => skip(SKIP_SECONDS)}
              aria-label="Tới 10 giây"
            >
              +10s
            </button>
          </div>

          <div className="flex min-w-40 flex-1 items-center gap-2">
            <span className="w-10 text-right text-xs text-ink-faint tabular-nums">
              {clock(time)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(time, duration || 0)}
              onChange={(e) => {
                const el = audio();
                if (!el) return;
                el.currentTime = Number(e.target.value);
                setTime(el.currentTime);
              }}
              aria-label="Vị trí phát"
              className="h-1.5 min-w-0 flex-1 accent-brand"
            />
            <span className="w-10 text-xs text-ink-faint tabular-nums">
              {clock(duration)}
            </span>
          </div>

          <label className="flex items-center gap-1.5 text-sm text-ink-muted">
            Tốc độ
            <select
              value={speed}
              onChange={(e) => {
                const next = Number(e.target.value) as (typeof SPEEDS)[number];
                setSpeed(next);
                const el = audio();
                if (el) el.playbackRate = next;
              }}
              className="rounded-lg border border-hairline bg-surface px-2 py-1 text-sm text-ink"
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s === 1 ? 'Bình thường' : `${s}×`}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </section>
  );
}
