'use client';

import { useRef, useState, useTransition } from 'react';

import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  sendSurveyResponse,
  type SurveyBranch,
  type SurveyConfig,
} from '@/lib/actions/feedback';

type ML = Record<string, string> | undefined;
const vi = (v: ML, fallback = '') => v?.vi?.trim() || fallback;
/** Câu hỏi của admin có thể là HTML đơn giản; web hiện chữ thuần. */
const plain = (s: string) => s.replace(/<[^>]+>/g, '').trim();

type Step = 'rating' | 'closed' | 'open' | 'thanks';

/**
 * Nút "Có góp ý?" + hộp khảo sát ba bước của app (`in_app_survey`): chọn mức
 * cảm nhận (mỗi mức là một nhánh) → câu hỏi đóng của nhánh → góp ý mở → gửi.
 * Trang chỉ gắn nút khi cấu hình dùng được (`getSurveyConfig`).
 */
export function InAppSurvey({ config }: { config: SurveyConfig }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>('rating');
  const [branch, setBranch] = useState<SurveyBranch | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setStep('rating');
    setBranch(null);
    setSelected([]);
    setFeedback('');
    setError(null);
    ref.current?.showModal();
  }

  function toggle(id: string) {
    const single = branch?.closedQuestion?.type !== 'multiple_choice';
    setSelected((cur) =>
      single
        ? [id]
        : cur.includes(id)
          ? cur.filter((x) => x !== id)
          : [...cur, id],
    );
  }

  function submit(withFeedback: boolean) {
    if (!branch) return;
    setError(null);
    startTransition(async () => {
      const res = await sendSurveyResponse({
        branchId: branch.id,
        selectedOptionIds: selected,
        feedback: withFeedback ? feedback : '',
      });
      if (res.ok) setStep('thanks');
      else setError(res.error);
    });
  }

  const count = config.branches.length;

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="Có góp ý? HDDhistory luôn lắng nghe."
        className="flex w-full items-center gap-3 rounded-xl border border-brand-200 bg-surface p-4 text-left transition hover:border-brand"
      >
        <span aria-hidden className="text-2xl">💬</span>
        <span>
          <span className="block font-semibold text-brand-900">Có góp ý?</span>
          <span className="text-sm text-ink-muted">HDDhistory luôn lắng nghe.</span>
        </span>
      </button>

      <dialog
        ref={ref}
        aria-labelledby="survey-title"
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-hairline bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
      >
        <div className="space-y-4 p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="survey-title" className="text-lg font-bold text-brand-900">
              {step === 'thanks'
                ? 'Cảm ơn bạn đã góp ý!'
                : step === 'rating'
                  ? plain(vi(config.introQuestion?.question, 'Bạn thấy HDDhistory thế nào?'))
                  : step === 'closed'
                    ? plain(vi(branch?.closedQuestion?.question))
                    : plain(vi(branch?.openQuestion?.question, 'Bạn muốn HDDhistory cải thiện điều gì?'))}
            </h2>
            <button
              type="button"
              aria-label="Đóng khảo sát"
              onClick={() => ref.current?.close()}
              className="text-xl leading-none text-ink-muted hover:text-ink"
            >
              ×
            </button>
          </div>

          {step === 'rating' ? (
            <>
              <div className="flex justify-between gap-2">
                {config.branches.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`Mức đánh giá ${i + 1}`}
                    onClick={() => {
                      setBranch(b);
                      setSelected([]);
                      setStep('closed');
                    }}
                    className="grid size-14 place-items-center rounded-full border border-hairline transition hover:border-brand hover:bg-brand-50"
                  >
                    {b.emoji?.lightUrl || b.emoji?.darkUrl ? (
                      // Biểu tượng cảm xúc do admin tải lên CDN.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={b.emoji.lightUrl || b.emoji.darkUrl}
                        alt=""
                        className="size-9"
                      />
                    ) : (
                      <span className="text-2xl">{b.emoji?.name}</span>
                    )}
                  </button>
                ))}
              </div>
              {count > 1 ? (
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Rất tệ</span>
                  <span>Tuyệt vời</span>
                </div>
              ) : null}
            </>
          ) : null}

          {step === 'closed' && branch ? (
            <>
              {vi(branch.closedQuestion?.guide) ? (
                <p className="text-sm text-ink-muted">
                  {plain(vi(branch.closedQuestion?.guide))}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {(branch.closedQuestion?.options ?? []).map((o) => {
                  const on = selected.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(o.id)}
                      className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                        on
                          ? 'border-brand bg-brand text-white'
                          : 'border-hairline bg-surface hover:border-brand-200'
                      }`}
                    >
                      {o.icon ? `${o.icon} ` : ''}
                      {vi(o.value, o.id)}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!selected.length}
                onClick={() => setStep('open')}
                className={`${buttonClass.primary} w-full`}
              >
                Tiếp tục
              </button>
            </>
          ) : null}

          {step === 'open' ? (
            <>
              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                maxLength={1000}
                rows={4}
                placeholder="Có thể nếu HDDhistory..."
                aria-label="Phản hồi khảo sát"
                className={inputClass}
              />
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <button
                type="button"
                disabled={!feedback.trim() || pending}
                onClick={() => submit(true)}
                className={`${buttonClass.primary} w-full`}
              >
                Gửi góp ý
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => submit(false)}
                className={`${buttonClass.ghost} w-full`}
              >
                Gửi không kèm góp ý
              </button>
            </>
          ) : null}

          {step === 'thanks' ? (
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className={`${buttonClass.primary} w-full`}
            >
              Đóng
            </button>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
