'use server';

/**
 * Câu nói (record) trong bài học và nhập vai: tải ghi âm lên R2 rồi chấm
 * điểm bằng dịch vụ AI (`/score-record`), ghi kết quả câu như
 * `speaking_cubit.dart` của app (`passed: true`, điểm AI chấm).
 */
import { attempt, type ActionResult } from '../action-result';
import { AiServiceError, scoreRecord } from '../ai-service';
import { request } from '../api';
import { isUploadUrl, requireVerifiedUser } from '../session-guard';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_AUDIO = 10 * 1024 * 1024;
const AI_FAILED =
  'Chưa chấm được câu trả lời lúc này. Bạn có thể thử lại sau hoặc làm tiếp.';

/** Tải tệp ghi âm (trường `file`) lên, trả URL công khai. */
export async function uploadSpeakingAudio(
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  if (!(await requireVerifiedUser()))
    return { ok: false, error: 'Phiên đăng nhập đã hết. Đăng nhập lại.' };
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: 'Chưa có bản ghi âm.' };
  if (file.size > MAX_AUDIO) return { ok: false, error: 'Bản ghi âm quá dài.' };
  if (!file.type.startsWith('audio/'))
    return { ok: false, error: 'Tệp ghi âm không hợp lệ.' };

  const ext = file.type.includes('mp4') ? 'm4a' : file.type.includes('ogg') ? 'ogg' : 'webm';
  const upload = new FormData();
  upload.append('file', file, `answer.${ext}`);
  upload.append('key', `${crypto.randomUUID()}.${ext}`);
  upload.append('prefix', 'audio_');
  upload.append('folder', 'user_lesson');
  return attempt(async () => {
    const data = await request<{ url: string }>('/api/v1/cloudflares/upload', {
      method: 'POST',
      body: upload,
    });
    return { url: data.url };
  });
}

export interface SpeakingScoreInput {
  question: string;
  criteria: { criteria: string; maxScore: number }[];
  keypointTitle?: string;
  keypointDescription?: string;
  audioUrl?: string;
  answerText?: string;
  /** Ghi tiến độ khi có đủ; thiếu thì chỉ chấm. */
  progress?: {
    exerciseId: string;
    courseId: string;
    lessonId: string;
    keypointId: string;
  };
}

export async function scoreSpeaking(
  input: SpeakingScoreInput,
): Promise<ActionResult<{ score: number }>> {
  const user = await requireVerifiedUser();
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết. Đăng nhập lại.' };
  const audioUrl = typeof input.audioUrl === 'string' ? input.audioUrl : '';
  const answerText = typeof input.answerText === 'string' ? input.answerText.slice(0, 4000) : '';
  if (audioUrl && !isUploadUrl(audioUrl))
    return { ok: false, error: 'Tệp ghi âm không hợp lệ.' };
  if (!audioUrl && !answerText.trim())
    return { ok: false, error: 'Chưa có câu trả lời.' };

  const criteria: Record<string, number> = {};
  for (const c of (input.criteria ?? []).slice(0, 20)) {
    if (c?.criteria) criteria[String(c.criteria).slice(0, 500)] = Number(c.maxScore) || 0;
  }
  const theory: Record<string, string> = {};
  if (input.keypointTitle) theory[input.keypointTitle] = input.keypointDescription ?? '';

  let score: number;
  try {
    const result = await scoreRecord({
      question: String(input.question ?? '').slice(0, 2000),
      criteria,
      theory,
      user_answer_type: audioUrl ? 'audio' : 'text',
      ...(audioUrl ? { audio_url: audioUrl } : { answer_text: answerText }),
    });
    score = Number(result.score) || 0;
  } catch (error) {
    if (error instanceof AiServiceError) return { ok: false, error: AI_FAILED };
    throw error;
  }

  const p = input.progress;
  if (p && [p.exerciseId, p.courseId, p.lessonId, p.keypointId].every((v) => ID.test(v ?? ''))) {
    await request('/api/v1/courses-user-progress/exercises', {
      method: 'PUT',
      body: {
        userId: user.id,
        courseId: p.courseId,
        lessonId: p.lessonId,
        keypointId: p.keypointId,
        exercises: [
          {
            exerciseId: p.exerciseId,
            type: 'record',
            passed: true,
            score: Math.round(score),
            recordAnswer: { record: audioUrl, review: answerText },
          },
        ],
      },
    }).catch(() => null);
  }
  return { ok: true, data: { score } };
}
