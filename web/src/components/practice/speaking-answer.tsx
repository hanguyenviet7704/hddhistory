'use client';

import { useRef, useState } from 'react';

import { QuestionPrompt } from '@/components/practice/question-parts';
import { Recorder } from '@/components/practice/recorder';
import { buttonClass, inputClass } from '@/components/ui-classes';
import { scoreSpeaking, uploadSpeakingAudio } from '@/lib/actions/speaking';
import { isStreamError, splitFeedback, ssePayloads } from '@/lib/ai-feedback-parse';
import type { Question } from '@/lib/practice';
import { mlText, type ExerciseProgressData } from '@/lib/practice-scoring';

type Mode = 'audio' | 'text';
type Phase = 'answer' | 'scoring' | 'result';

/**
 * Câu nói: ghi âm (hoặc gõ) → tải lên → AI chấm điểm + nhận xét luồng.
 * Như app, câu nói luôn tính là đã làm (`passed: true`) kèm điểm AI.
 */
export function SpeakingAnswer({
  question,
  onChecked,
  onNext,
  nextLabel,
}: {
  question: Question;
  onChecked: (check: { isCorrect: boolean; neutral: boolean; progress: ExerciseProgressData }) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [mode, setMode] = useState<Mode>('audio');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [phase, setPhase] = useState<Phase>('answer');
  const [error, setError] = useState('');
  const [score, setScore] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackState, setFeedbackState] = useState<'loading' | 'done' | 'failed'>('loading');
  const sent = useRef(false);

  const maxScore =
    question.maxScore ||
    question.scoringCriteria.reduce((sum, c) => sum + (c.maxScore || 0), 0);
  const canSubmit = mode === 'audio' ? !!blob : !!textAnswer.trim();

  async function streamFeedback(audioUrl: string) {
    setFeedback('');
    setFeedbackState('loading');
    try {
      const res = await fetch('/api/ai-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioUrl: audioUrl || undefined,
          answerText: audioUrl ? undefined : textAnswer,
          knowledge: question.scoringCriteria.map((c) => mlText(c.criteria)).join(' \n'),
        }),
      });
      if (!res.ok || !res.body) throw new Error();
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      let all = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const cut = buffer.lastIndexOf('\n');
        if (cut < 0) continue;
        const { text, done: finished } = ssePayloads(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 1);
        all += text;
        if (isStreamError(all)) throw new Error();
        setFeedback(all);
        if (finished) break;
      }
      setFeedbackState(all.trim() ? 'done' : 'failed');
    } catch {
      setFeedbackState('failed');
    }
  }

  async function submit() {
    setError('');
    setPhase('scoring');
    let audioUrl = '';
    if (mode === 'audio' && blob) {
      const form = new FormData();
      form.append('file', new File([blob], 'answer', { type: blob.type || 'audio/webm' }));
      const up = await uploadSpeakingAudio(form);
      if (!up.ok) {
        setError(up.error);
        setPhase('answer');
        return;
      }
      audioUrl = up.data.url;
    }
    void streamFeedback(audioUrl);
    const result = await scoreSpeaking({
      question: mlText(question.speechBubble),
      criteria: question.scoringCriteria.map((c) => ({
        criteria: mlText(c.criteria),
        maxScore: c.maxScore,
      })),
      keypointTitle: mlText(question.keypointTitle),
      keypointDescription: mlText(question.keypointDescription),
      audioUrl: audioUrl || undefined,
      answerText: audioUrl ? undefined : textAnswer,
    });
    const got = result.ok ? result.data.score : null;
    if (!result.ok) setError(result.error);
    setScore(got);
    setPhase('result');
    if (!sent.current && result.ok) {
      sent.current = true;
      onChecked({
        isCorrect: true,
        neutral: true,
        progress: {
          exerciseId: question.exerciseId,
          type: 'record',
          passed: true,
          score: Math.round(got ?? 0),
          recordAnswer: { record: audioUrl, review: audioUrl ? '' : textAnswer },
        },
      });
    }
  }

  const { good, improve } = splitFeedback(feedback);

  return (
    <div>
      <QuestionPrompt speechBubble={question.speechBubble} documents={question.document} />

      {phase === 'answer' ? (
        <div className="mt-4 space-y-3">
          <div className="inline-flex rounded-xl border border-hairline bg-surface p-1 text-sm" role="tablist">
            {(['audio', 'text'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 font-semibold ${mode === m ? 'bg-brand text-white' : 'text-brand-800'}`}
              >
                {m === 'audio' ? 'Nói' : 'Gõ chữ'}
              </button>
            ))}
          </div>
          {mode === 'audio' ? (
            <Recorder maxSeconds={question.maxDuration || 60} onRecorded={setBlob} />
          ) : (
            <textarea
              rows={4}
              value={textAnswer}
              onChange={(e) => setTextAnswer(e.target.value)}
              placeholder="Câu trả lời của bạn"
              className={inputClass}
            />
          )}
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onNext} className={buttonClass.ghost}>
              Bỏ qua
            </button>
            <button type="button" onClick={submit} disabled={!canSubmit} className={buttonClass.primary}>
              Gửi câu trả lời
            </button>
          </div>
        </div>
      ) : phase === 'scoring' ? (
        <p className="mt-4 rounded-xl bg-brand-50 p-4 text-sm text-ink-muted" role="status">
          Đang phân tích câu trả lời…
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-hairline bg-surface p-4">
            <p className="text-sm font-semibold text-ink">Phân tích câu trả lời</p>
            {score !== null ? (
              <p className="mt-1 text-2xl font-bold text-brand-800">
                {Math.round(score)}
                {maxScore ? <span className="text-base text-ink-muted"> / {maxScore}</span> : null}
              </p>
            ) : (
              <p className="mt-1 text-sm text-ink-muted">{error}</p>
            )}
            {feedbackState === 'loading' && !feedback ? (
              <p className="mt-2 text-sm text-ink-muted">Đang nhận xét…</p>
            ) : null}
            {good.length ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-emerald-800">Điểm tốt</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-ink">
                  {good.map((g) => <li key={g}>{g}</li>)}
                </ul>
              </div>
            ) : null}
            {improve.length ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-brand-800">Cần cải thiện</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-ink">
                  {improve.map((g) => <li key={g}>{g}</li>)}
                </ul>
              </div>
            ) : null}
            {feedbackState === 'done' && !good.length && !improve.length ? (
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{feedback}</p>
            ) : null}
            {feedbackState === 'failed' && score !== null ? (
              <p className="mt-2 text-sm text-ink-muted">Chưa có nhận xét chi tiết lúc này.</p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {score === null ? (
              <button type="button" onClick={() => setPhase('answer')} className={buttonClass.secondary}>
                Thử lại
              </button>
            ) : null}
            <button type="button" onClick={onNext} className={buttonClass.primary}>
              {nextLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
