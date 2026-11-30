'use client';

import { useEffect, useRef } from 'react';

/**
 * Trình phát video của bài học. Cha điều khiển nhảy mốc qua `seekTo`
 * (đổi `seekTo.key` mỗi lần bấm để nhảy lại cùng một giây vẫn chạy).
 */
export function VideoPlayer({
  url,
  poster,
  seekTo,
  onTime,
  onEnded,
}: {
  url: string;
  poster?: string;
  seekTo?: { second: number; key: number } | null;
  onTime?: (second: number) => void;
  onEnded?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || !seekTo) return;
    video.currentTime = seekTo.second;
    void video.play().catch(() => null);
  }, [seekTo]);

  return (
    <video
      ref={ref}
      src={url}
      poster={poster || undefined}
      controls
      autoPlay
      playsInline
      preload="metadata"
      onTimeUpdate={(e) => onTime?.(e.currentTarget.currentTime)}
      onEnded={onEnded}
      className="aspect-video w-full rounded-2xl bg-black"
    />
  );
}
