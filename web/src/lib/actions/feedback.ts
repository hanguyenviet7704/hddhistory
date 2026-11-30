'use server';

/**
 * Phản hồi bài học (`/courses-feedback`) và khảo sát trong app
 * (`/courses-in-app-survey`) — bám `lib/src/feedback/` và
 * `lib/src/in_app_survey/` của app.
 */
import { attempt, type ActionResult } from '../action-result';
import { request } from '../api';
import { getSessionUser } from '../session';

export type FeedbackType = 'complete' | 'incomplete';
export type FeedbackEntry = 'keypoint' | 'roleplay';

export type IncompleteReason =
  | 'hard_to_understand'
  | 'not_engaging'
  | 'poor_visuals'
  | 'hard_questions'
  | 'needs_more_examples';

interface UserFeedback {
  roleplayComplete?: { courseId?: string } | null;
  roleplayIncomplete?: { courseId?: string } | null;
  keypointComplete?: { courseId?: string } | null;
  keypointIncomplete?: { courseId?: string } | null;
}

/**
 * Người học đã gửi loại phản hồi này cho mục này chưa — app chỉ hỏi mỗi loại
 * một lần (`userHasKeypointFeedbackComplete`…). Lỗi thì coi như ĐÃ gửi: thà
 * không hỏi còn hơn hỏi lại người đã trả lời.
 */
export async function hasGivenFeedback(
  type: FeedbackType,
  entry: FeedbackEntry,
): Promise<boolean> {
  try {
    const me = await request<UserFeedback | null>(
      '/api/v1/courses-feedback/me',
      { revalidate: 0 },
    );
    const key = `${entry}${type === 'complete' ? 'Complete' : 'Incomplete'}` as keyof UserFeedback;
    return !!me?.[key]?.courseId;
  } catch {
    return true;
  }
}

export interface FeedbackInput {
  type: FeedbackType;
  entry: FeedbackEntry;
  courseId: string;
  lessonId: string;
  keypointId?: string;
  contentRating?: number;
  experienceRating?: number;
  reasons?: IncompleteReason[];
  comment?: string;
}

const clampRating = (n: unknown) =>
  typeof n === 'number' && n >= 0 && n <= 5 ? Math.round(n) : 0;

export async function sendCourseFeedback(
  input: FeedbackInput,
): Promise<ActionResult> {
  return attempt(async () => {
    const user = await getSessionUser();
    if (!user) throw new Error('Phiên đăng nhập đã hết. Đăng nhập lại.');
    const complete = input.type === 'complete';
    await request('/api/v1/courses-feedback', {
      method: 'PUT',
      body: {
        // Như app: userId lấy từ phiên, không tin client.
        userId: user.id,
        courseId: input.courseId,
        lessonId: input.lessonId,
        keypointId: input.keypointId ?? '',
        type: input.type,
        entry: input.entry,
        overallRating: 0,
        contentRating: complete ? clampRating(input.contentRating) : 0,
        experienceRating: complete ? clampRating(input.experienceRating) : 0,
        reasons: complete ? [] : (input.reasons ?? []),
        comment: (input.comment ?? '').trim().slice(0, 1000),
      },
    });
    return undefined;
  });
}

// ---------------------------------------------------------------------------
// Khảo sát trong app
// ---------------------------------------------------------------------------

type ML = Record<string, string> | undefined;

export interface SurveyOption {
  id: string;
  icon?: string;
  value?: ML;
}

export interface SurveyBranch {
  id: string;
  emoji?: { name?: string; darkUrl?: string; lightUrl?: string };
  closedQuestion?: {
    question?: ML;
    guide?: ML;
    type?: string;
    options?: SurveyOption[];
  };
  openQuestion?: { question?: ML; guide?: ML };
  index?: number;
}

export interface SurveyConfig {
  introQuestion?: { question?: ML; guide?: ML };
  branches: SurveyBranch[];
}

/**
 * Cấu hình khảo sát, hoặc null khi chưa dùng được — app ẩn hẳn nút "Có góp ý?"
 * nếu MỘT nhánh bất kỳ thiếu id, biểu tượng hay câu hỏi đóng (`hasUsableConfig`).
 */
export async function getSurveyConfig(): Promise<SurveyConfig | null> {
  try {
    const config = await request<SurveyConfig>(
      '/api/v1/courses-in-app-survey/config',
      { revalidate: 300 },
    );
    const branches = [...(config?.branches ?? [])].sort(
      (a, b) => (a.index ?? 0) - (b.index ?? 0),
    );
    const usable =
      branches.length > 0 &&
      branches.every(
        (b) =>
          b.id?.trim() &&
          (b.emoji?.lightUrl?.trim() ||
            b.emoji?.darkUrl?.trim() ||
            b.emoji?.name?.trim()) &&
          (b.closedQuestion?.options?.length ?? 0) > 0,
      );
    return usable ? { ...config, branches } : null;
  } catch {
    return null;
  }
}

export async function sendSurveyResponse(input: {
  branchId: string;
  selectedOptionIds: string[];
  feedback: string;
}): Promise<ActionResult> {
  return attempt(async () => {
    await request('/api/v1/courses-in-app-survey/responses', {
      method: 'POST',
      body: {
        branchId: input.branchId,
        selectedOptionIds: input.selectedOptionIds,
        ...(input.feedback.trim()
          ? { feedback: input.feedback.trim().slice(0, 1000) }
          : {}),
      },
    });
    return undefined;
  });
}
