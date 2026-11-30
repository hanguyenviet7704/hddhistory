'use client';

import { useEffect, useRef, useState } from 'react';

import { buttonClass } from '@/components/ui-classes';

/** Định dạng trình duyệt ghi được — Safari chỉ có mp4. */
function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined;
}

/**
 * Ghi âm bằng MediaRecorder → Blob. Tự dừng khi chạm `maxSeconds`.
 * Ghi xong cho nghe lại; `onRecorded(null)` khi người học ghi lại.
 */
export function Recorder({
  maxSeconds = 60,
  disabled,
  onRecorded,
}: {
  maxSeconds?: number;
  disabled?: boolean;
  onRecorded: (blob: Blob | null) => void;
}) {
  const [state, setState] = useState<'idle' | 'recording' | 'done'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  async function start() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Trình duyệt này không ghi âm được. Hãy gõ câu trả lời.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Chưa được phép dùng micro. Cho phép micro trong trình duyệt hoặc gõ câu trả lời.');
      return;
    }
    const mimeType = pickMime();
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (timer.current) clearInterval(timer.current);
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
      setPreview(URL.createObjectURL(blob));
      setState('done');
      onRecorded(blob);
    };
    recorder.current = rec;
    rec.start();
    setElapsed(0);
    setState('recording');
    const began = Date.now();
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setElapsed(s);
      if (s >= maxSeconds && rec.state === 'recording') rec.stop();
    }, 250);
  }

  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }

  function reset() {
    setPreview('');
    setState('idle');
    onRecorded(null);
  }

  return (
    <div className="space-y-3">
      {state === 'recording' ? (
        <button type="button" onClick={stop} className={buttonClass.danger}>
          <span className="size-2.5 animate-pulse rounded-full bg-white" aria-hidden />
          Dừng ghi · {elapsed}s / {maxSeconds}s
        </button>
      ) : state === 'done' ? (
        <div className="flex flex-wrap items-center gap-2">
          <audio src={preview} controls className="h-10 max-w-full" />
          <button type="button" onClick={reset} disabled={disabled} className={buttonClass.ghost}>
            Ghi lại
          </button>
        </div>
      ) : (
        <button type="button" onClick={start} disabled={disabled} className={buttonClass.primary}>
          🎙 Chạm để nói
        </button>
      )}
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
