/**
 * Chuyển tiếp luồng nhận xét AI (`/feedback-stream`, SSE) cho trình duyệt,
 * để trình duyệt không thấy địa chỉ dịch vụ AI. Chỉ người đã đăng nhập.
 */
import { AI_LANGUAGE, AiServiceError, feedbackStream } from '@/lib/ai-service';
import { isUploadUrl, requireVerifiedUser } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const MAX = 4000;

export async function POST(req: Request): Promise<Response> {
  if (!(await requireVerifiedUser())) {
    return Response.json({ error: 'Phiên đăng nhập đã hết.' }, { status: 401 });
  }
  let input: Record<string, unknown>;
  try {
    input = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Yêu cầu không hợp lệ.' }, { status: 400 });
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX) : '');
  const audioUrl = str(input.audioUrl);
  const answerText = str(input.answerText);
  if (audioUrl && !isUploadUrl(audioUrl)) {
    return Response.json({ error: 'Tệp ghi âm không hợp lệ.' }, { status: 400 });
  }
  if (!audioUrl && !answerText.trim()) {
    return Response.json({ error: 'Chưa có câu trả lời.' }, { status: 400 });
  }

  try {
    const upstream = await feedbackStream({
      input_type: audioUrl ? 'audio' : 'text',
      ...(audioUrl ? { audio_url: audioUrl } : { answer_text: answerText }),
      knowledge: str(input.knowledge),
      origin_language: AI_LANGUAGE,
      language_feedback: AI_LANGUAGE,
    });
    return new Response(upstream.body, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (error) {
    const message =
      error instanceof AiServiceError ? error.message : 'Không nối được dịch vụ AI.';
    return Response.json({ error: message }, { status: 502 });
  }
}
