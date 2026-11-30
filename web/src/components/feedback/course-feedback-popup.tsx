'use client';

import { useEffect, useRef, useState, useTransition } from 'react';

import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  hasGivenFeedback,
  sendCourseFeedback,
  type FeedbackEntry,
  type FeedbackType,
  type IncompleteReason,
} from '@/lib/actions/feedback';

import { clearPendingIncompleteFeedback } from './pending-feedback';

const REASONS: { value: IncompleteReason; label: string }[] = [
  { value: 'hard_to_understand', label: 'Khó hiểu' },
  { value: 'not_engaging', label: 'Không hấp dẫn' },
  { value: 'poor_visuals', label: 'Hình ảnh kém' },
  { value: 'hard_questions', label: 'Câu hỏi khó' },
  { value: 'needs_more_examples', label: 'Cần thêm ví dụ' },
];

/** App hỏi "Bạn thấy bài học thế nào?" đúng một lần, ở bài đầu tiên. */
const FIRST_COMPLETE_KEY = 'hdd_feedback_first_complete_shown';

function Stars({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-medium text-brand-900">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} sao`}
            onClick={() => onChange(n)}
            className={`text-2xl leading-none transition ${
              n <= value ? 'text-brand' : 'text-brand-200 hover:text-brand-400'
            }`}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Hộp hỏi phản hồi sau một phần học — `feedback_complete_lesson_popup` và
 * `feedback_incomplete_lesson_popup` của app.
 *
 * Tự quyết có hiện hay không, như app: hỏi API xem đã gửi loại phản hồi này
 * chưa (`/courses-feedback/me`); với "hoàn thành" còn chỉ hỏi một lần duy
 * nhất trên trình duyệt này. Gắn vào trang là đủ, không cần điều kiện bên ngoài.
 */
export function CourseFeedbackPopup({
  type,
  entry = 'keypoint',
  courseId,
  lessonId,
  keypointId,
  delayMs = 1000,
}: {
  type: FeedbackType;
  entry?: FeedbackEntry;
  courseId: string;
  lessonId: string;
  keypointId?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [content, setContent] = useState(0);
  const [experience, setExperience] = useState(0);
  const [reasons, setReasons] = useState<IncompleteReason[]>([]);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!courseId || !lessonId) return;
    // Phần học đã xong: không còn gì để hỏi "vì sao bỏ dở".
    if (type === 'complete') clearPendingIncompleteFeedback();
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (type === 'complete') {
        try {
          if (localStorage.getItem(FIRST_COMPLETE_KEY)) return;
        } catch {
          // Không đọc được bộ nhớ trình duyệt: vẫn dựa vào API bên dưới.
        }
      }
      if (await hasGivenFeedback(type, entry)) return;
      if (cancelled) return;
      if (type === 'complete') {
        try {
          localStorage.setItem(FIRST_COMPLETE_KEY, '1');
        } catch {
          // bỏ qua
        }
      }
      ref.current?.showModal();
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [type, entry, courseId, lessonId, delayMs]);

  const canSend =
    type === 'complete' ? content > 0 && experience > 0 : reasons.length > 0;

  function send() {
    setError(null);
    startTransition(async () => {
      const res = await sendCourseFeedback({
        type,
        entry,
        courseId,
        lessonId,
        keypointId,
        contentRating: content,
        experienceRating: experience,
        reasons,
        comment,
      });
      if (res.ok) setDone(true);
      else setError(res.error);
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="course-feedback-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-hairline bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
    >
      <div className="space-y-4 p-5 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="course-feedback-title" className="text-lg font-bold text-brand-900">
            {done
              ? 'Phản hồi của bạn làm chúng tôi vui hơn!'
              : type === 'complete'
                ? 'Bạn thấy bài học thế nào?'
                : 'Khoan đã!! Hãy cho chúng tôi biết điều gì đã xảy ra'}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => ref.current?.close()}
            className="text-xl leading-none text-ink-muted hover:text-ink"
          >
            ×
          </button>
        </div>

        {done ? (
          <>
            <p className="text-sm text-ink-muted">
              Cảm ơn bạn đã cùng xây dựng HDDhistory
            </p>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className={`${buttonClass.primary} w-full`}
            >
              Đóng
            </button>
          </>
        ) : (
          <>
            {type === 'complete' ? (
              <div className="space-y-3">
                <Stars label="Nội dung" value={content} onChange={setContent} />
                <Stars
                  label="Trải nghiệm"
                  value={experience}
                  onChange={setExperience}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-ink-muted">
                  Phản hồi của bạn giúp chúng tôi cải thiện trải nghiệm chung
                </p>
                <p className="font-medium text-brand-900">
                  Điều gì khiến bạn khó tiếp tục?
                </p>
                <div className="flex flex-wrap gap-2">
                  {REASONS.map((r) => {
                    const on = reasons.includes(r.value);
                    return (
                      <button
                        key={r.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setReasons((cur) =>
                            on
                              ? cur.filter((x) => x !== r.value)
                              : [...cur, r.value],
                          )
                        }
                        className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                          on
                            ? 'border-brand bg-brand text-white'
                            : 'border-hairline bg-surface text-ink hover:border-brand-200'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Chia sẻ suy nghĩ của bạn..."
              aria-label="Góp ý thêm"
              className={inputClass}
            />
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <button
              type="button"
              disabled={!canSend || pending}
              onClick={send}
              className={`${buttonClass.primary} w-full`}
            >
              Gửi phản hồi
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
