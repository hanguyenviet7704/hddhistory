/**
 * Nhập vai: learning item kiểu `roleplay` mang `roleplay` {image, contents,
 * missions}. Mỗi nội dung là hội thoại, lời dẫn, chuyển cảnh hoặc một câu
 * bài tập. Hình dạng lấy từ `lib/src/roleplay/data/models/` của app.
 */
import 'server-only';

import { ApiError, request } from './api';
import { getLesson, type MultiLang } from './content';
import { toQuestion, type Question } from './practice';

export type RoleplayContent =
  | {
      id: number;
      type: 'conversation';
      position: 'left' | 'right';
      avatarName: string;
      avatarUrl: string;
      content: MultiLang;
      audio: MultiLang;
    }
  | { id: number; type: 'leading_text'; content: MultiLang; audio: MultiLang }
  | { id: number; type: 'transition'; content: MultiLang; icon: string }
  | { id: number; type: 'exercise'; question: Question };

export interface Roleplay {
  itemId: string;
  title: MultiLang;
  description: MultiLang;
  image: string;
  missions: MultiLang[];
  contents: RoleplayContent[];
  /** Bài học chứa nhập vai — cần để ghi tiến độ. */
  lessonId: string;
  courseId: string;
  progess?: string;
  estimateMinutes?: number;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const ml = (v: unknown): MultiLang => obj(v) as MultiLang;

export function toRoleplayContents(raw: unknown): RoleplayContent[] {
  const out: RoleplayContent[] = [];
  for (const item of arr(raw)) {
    const c = obj(item);
    const id = Number(c.id) || out.length;
    switch (c.type) {
      case 'leading_text': {
        const l = obj(c.leadingText);
        out.push({ id, type: 'leading_text', content: ml(l.content), audio: ml(l.audio) });
        break;
      }
      case 'transition': {
        const t = obj(c.transition);
        out.push({ id, type: 'transition', content: ml(t.content), icon: str(t.icon) });
        break;
      }
      case 'exercise':
        out.push({ id, type: 'exercise', question: toQuestion(c.exercise) });
        break;
      case 'conversation':
      case undefined: {
        const v = obj(c.conversation);
        const avatar = obj(v.avatar);
        out.push({
          id,
          type: 'conversation',
          position: v.position === 'right' ? 'right' : 'left',
          avatarName: str(avatar.name),
          avatarUrl: str(avatar.url),
          content: ml(v.content),
          audio: ml(v.audio),
        });
        break;
      }
    }
  }
  return out;
}

async function getItem(id: string): Promise<Raw | null> {
  try {
    return obj(
      await request<unknown>(`/api/v1/courses-learning-items/${encodeURIComponent(id)}`, {
        revalidate: 0,
      }),
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/**
 * `id` là learning item hoặc bài học (lộ trình có khi chỉ biết bài). Trả
 * `null` khi không có nhập vai nào ở đó.
 */
export async function getRoleplay(id: string, lessonHint?: string): Promise<Roleplay | null> {
  let item = await getItem(id);
  let lessonId = lessonHint ?? '';
  let lesson: (Awaited<ReturnType<typeof getLesson>> & { learningItemId?: string; progess?: string }) | null = null;

  if (!item || item.type !== 'roleplay') {
    try {
      lesson = await getLesson(id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
    if (!lesson?.learningItemId) return null;
    lessonId = lesson._id;
    item = await getItem(lesson.learningItemId);
    if (!item || item.type !== 'roleplay') return null;
  } else if (lessonId) {
    lesson = await getLesson(lessonId).catch(() => null);
  }

  const roleplay = obj(item.roleplay);
  return {
    itemId: str(item._id),
    title: ml(lesson?.title ?? item.title),
    description: ml(lesson?.description ?? item.description),
    image: str(roleplay.image) || str(item.image),
    missions: arr(roleplay.missions).map((m) => ml(obj(m).content)),
    contents: toRoleplayContents(roleplay.contents),
    lessonId,
    courseId: lesson?.courseId ?? '',
    progess: lesson?.progess,
    estimateMinutes: lesson?.estimateCompleTimeNumber,
  };
}
