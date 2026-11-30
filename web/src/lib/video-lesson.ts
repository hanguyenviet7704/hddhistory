/**
 * Bài học video: bài (`courses-lessons/{id}`) mang `video` {url, thumbnail,
 * summary}; ghi chú của người học gắn vào một mốc giây trong video.
 *
 * Hình dạng lấy từ app (`lib/src/video_lesson/`). Ghi chú trên app là Quill
 * delta (JSON) hoặc chữ thường đời cũ — web đọc cả hai, ghi chữ thường bọc
 * trong delta để app mở lại được.
 */
import 'server-only';

import { request, type PageBreak } from './api';
import { getLesson, type LessonDetail, type MultiLang, type ProgressState } from './content';

export interface LessonVideo {
  url?: string;
  thumbnail?: string;
  summary?: MultiLang;
}

export interface VideoLesson extends LessonDetail {
  courseId?: string;
  learningItemId?: string;
  video?: LessonVideo;
  progess?: ProgressState;
}

export interface VideoNote {
  id: string;
  courseId?: string;
  nodeId?: string;
  lessonId?: string;
  content: string;
  atSecond?: number | null;
}

export async function getVideoLesson(lessonId: string): Promise<VideoLesson> {
  return (await getLesson(lessonId)) as VideoLesson;
}

export async function getVideoNotes(scope: {
  courseId: string;
  nodeId: string;
  lessonId: string;
}): Promise<VideoNote[]> {
  const params = new URLSearchParams({ ...scope, page: '1', take: '100' });
  const page = await request<PageBreak<VideoNote>>(
    `/api/v1/courses-user-video-lesson-activity?${params.toString()}`,
    { revalidate: 0 },
  );
  return page?.items ?? [];
}
