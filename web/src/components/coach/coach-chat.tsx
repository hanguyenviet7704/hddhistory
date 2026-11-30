'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  askCoach,
  getCoachConversation,
  startCoachConversation,
} from '@/lib/actions/coach';
import {
  COACH_QUESTION_MAX_LENGTH,
  type CoachConversation,
  type CoachEntityRef,
  type CoachFailure,
  type CoachFact,
  type CoachTurn,
  type CoachTurnStatus,
} from '@/lib/coach';
import { TYPE_COLORS } from '@/lib/kg';

/**
 * Coach lịch sử: hỏi một câu, nhận câu trả lời có dẫn nguồn `[n]`, cùng thực
 * thể và câu hỏi gợi ý để hỏi tiếp. Luồng và câu chữ theo app
 * (`hddhistory-flutter/lib/src/coach/`).
 */

const FAILURE_TEXT: Record<CoachFailure, string> = {
  paused: 'Coach đang tạm nghỉ, bạn quay lại sau nhé.',
  quota: 'Hôm nay bạn đã hỏi đủ số câu, mai hỏi tiếp nhé.',
  unavailable:
    'Tư liệu lịch sử tạm thời chưa truy cập được. Bạn thử lại sau ít phút nhé.',
  network: 'Mất kết nối mạng rồi. Bạn kiểm tra mạng rồi thử lại nhé.',
  notFound:
    'Cuộc trò chuyện này không còn nữa. Bấm thử lại để mình mở cuộc mới nhé.',
  invalid: 'Câu hỏi cần từ 1 đến 500 ký tự nhé.',
  unknown: 'Có lỗi ở phía mình. Bạn thử lại nhé.',
};

/** Tạm nghỉ và hết lượt là trạng thái của server — bấm lại cũng vậy thôi. */
const retryable = (failure: CoachFailure) =>
  failure !== 'paused' && failure !== 'quota';

const STATUS_LABEL: Partial<Record<CoachTurnStatus, string>> = {
  no_data: 'Tư liệu chưa có',
  out_of_scope: 'Ngoài chủ đề lịch sử',
  fallback: 'Trích nguyên từ tư liệu',
};

/**
 * Nhớ cuộc trò chuyện đang dở qua lần tải lại trang, 30 phút — như
 * `CoachConversationMemory` của app. Chỉ giữ id; nội dung luôn nạp lại.
 */
const MEMORY_KEY = 'hdd.coach.conversation';
const MEMORY_TTL_MS = 30 * 60 * 1000;

function recall(): string | null {
  try {
    const raw = sessionStorage.getItem(MEMORY_KEY);
    if (!raw) return null;
    const { id, at } = JSON.parse(raw) as { id: string; at: number };
    return Date.now() - at > MEMORY_TTL_MS ? null : id;
  } catch {
    return null;
  }
}

function remember(id: string | null) {
  try {
    if (id) {
      sessionStorage.setItem(MEMORY_KEY, JSON.stringify({ id, at: Date.now() }));
    } else {
      sessionStorage.removeItem(MEMORY_KEY);
    }
  } catch {
    // Không lưu được thì lần sau mở cuộc mới — không sao.
  }
}

/** "Trần Hưng Đạo (Trần Quốc Tuấn)" → "Trần Hưng Đạo". */
function shortName(name: string): string {
  const short = name.replace(/\s*\([^)]*\)/g, '').trim();
  return short || name.trim();
}

type Phase = 'opening' | 'ready' | 'failed';

export function CoachChat() {
  const [phase, setPhase] = useState<Phase>('opening');
  const [openFailure, setOpenFailure] = useState<CoachFailure | null>(null);
  const [conversation, setConversation] = useState<CoachConversation | null>(
    null,
  );
  const [turns, setTurns] = useState<CoachTurn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [askFailure, setAskFailure] = useState<CoachFailure | null>(null);
  const [draft, setDraft] = useState('');
  const bottom = useRef<HTMLDivElement>(null);

  const apply = useCallback((next: CoachConversation) => {
    remember(next.id);
    setConversation(next);
    setTurns(next.turns);
    setPending(null);
    setAskFailure(null);
    setPhase('ready');
  }, []);

  const startNew = useCallback(async () => {
    setPhase('opening');
    const result = await startCoachConversation();
    if (result.ok) {
      apply(result.data);
    } else {
      setOpenFailure(result.failure);
      setPhase('failed');
    }
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = recall();
      if (id) {
        const result = await getCoachConversation(id);
        if (cancelled) return;
        if (result.ok) return apply(result.data);
        remember(null);
      }
      if (!cancelled) await startNew();
    })();
    return () => {
      cancelled = true;
    };
  }, [apply, startNew]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, pending, sending, askFailure]);

  const blocked = askFailure === 'paused' || askFailure === 'quota';
  const canAsk = phase === 'ready' && !sending && !blocked;

  async function send(text: string, conversationId = conversation?.id) {
    const question = text.trim();
    if (!question || !conversationId) return;
    setSending(true);
    setPending(question);
    setAskFailure(null);
    const result = await askCoach(conversationId, question);
    setSending(false);
    if (result.ok) {
      remember(conversationId);
      setTurns((list) => [...list, result.data]);
      setPending(null);
    } else {
      setAskFailure(result.failure);
    }
  }

  function ask(text: string) {
    if (!canAsk) return;
    setDraft('');
    void send(text);
  }

  async function retryAsk() {
    if (!pending || sending) return;
    // Cuộc trò chuyện không còn trên server: mở lại rồi hỏi lại đúng câu đó.
    if (askFailure === 'notFound') {
      remember(null);
      const result = await startCoachConversation();
      if (!result.ok) return setAskFailure(result.failure);
      setConversation(result.data);
      setTurns([]);
      remember(result.data.id);
      return send(pending, result.data.id);
    }
    return send(pending);
  }

  function restart() {
    if (sending) return;
    remember(null);
    setTurns([]);
    void startNew();
  }

  if (phase === 'opening') {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-ink-faint">
        Đang mở cuộc trò chuyện…
      </div>
    );
  }

  if (phase === 'failed' || !conversation) {
    const failure = openFailure ?? 'unknown';
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-semibold text-ink">Chưa mở được Coach</p>
        <p className="text-sm text-ink-muted">{FAILURE_TEXT[failure]}</p>
        {retryable(failure) ? (
          <button
            type="button"
            className={buttonClass.secondary}
            onClick={() => void startNew()}
          >
            Thử lại
          </button>
        ) : null}
      </div>
    );
  }

  const topic = conversation.context.title;
  const last = turns.at(-1);
  const followUps = last ? last.followUps : [];
  const suggestions = last ? last.suggestions : conversation.suggestions;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        <div className="flex flex-col gap-3">
          <CoachBubble>
            {topic
              ? `Mình sẵn sàng trò chuyện về ${topic}. Bạn muốn biết điều gì nào?`
              : 'Chào bạn! Mình là Coach lịch sử. Bạn muốn tìm hiểu nhân vật, sự kiện hay triều đại nào? Mình trả lời dựa trên tư liệu của app và luôn ghi rõ nguồn.'}
          </CoachBubble>

          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-3">
              <QuestionBubble text={turn.question} />
              <AnswerBubble turn={turn} />
            </div>
          ))}

          {pending ? <QuestionBubble text={pending} /> : null}
          {sending ? <Typing /> : null}

          {!sending && askFailure ? (
            <div
              className={`max-w-[86%] self-start rounded-2xl rounded-bl-sm border px-4 py-3 text-sm ${
                retryable(askFailure)
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-hairline bg-surface-alt text-ink-muted'
              }`}
            >
              <p>{FAILURE_TEXT[askFailure]}</p>
              {retryable(askFailure) && pending ? (
                <button
                  type="button"
                  className={`${buttonClass.ghost} mt-2 -ml-3`}
                  onClick={() => void retryAsk()}
                >
                  Thử lại
                </button>
              ) : null}
            </div>
          ) : null}

          {canAsk && !askFailure ? (
            <NextQuestions
              followUps={followUps}
              suggestions={suggestions}
              onAsk={ask}
            />
          ) : null}
          <div ref={bottom} />
        </div>
      </div>

      <form
        className="border-t border-hairline bg-surface p-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor="coach-input" className="sr-only">
            Câu hỏi cho Coach
          </label>
          <textarea
            id="coach-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter gửi, Shift+Enter xuống dòng — như mọi khung chat.
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                ask(draft);
              }
            }}
            rows={2}
            maxLength={COACH_QUESTION_MAX_LENGTH}
            disabled={blocked}
            placeholder={
              askFailure === 'paused'
                ? 'Coach đang tạm nghỉ'
                : askFailure === 'quota'
                  ? 'Hôm nay bạn đã hỏi đủ số câu'
                  : 'Hỏi về một nhân vật, sự kiện…'
            }
            className={`${inputClass} resize-none py-2 text-sm`}
          />
          <button
            type="submit"
            disabled={!canAsk || !draft.trim()}
            className={buttonClass.primary}
          >
            Gửi
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs text-ink-faint">
          <button
            type="button"
            onClick={restart}
            disabled={sending}
            className="font-semibold text-brand-700 hover:underline disabled:opacity-50"
          >
            Cuộc trò chuyện mới
          </button>
          <span>
            {draft.length}/{COACH_QUESTION_MAX_LENGTH}
          </span>
        </div>
      </form>
    </div>
  );
}

function CoachBubble({
  children,
  tone = 'plain',
}: {
  children: React.ReactNode;
  tone?: 'plain' | 'muted' | 'brand';
}) {
  const look =
    tone === 'muted'
      ? 'border-hairline bg-surface-alt'
      : tone === 'brand'
        ? 'border-brand-200 bg-brand-50'
        : 'border-hairline bg-surface';
  return (
    <div
      className={`max-w-[86%] self-start rounded-2xl rounded-bl-sm border px-4 py-3 text-sm leading-relaxed text-ink ${look}`}
    >
      {children}
    </div>
  );
}

function QuestionBubble({ text }: { text: string }) {
  return (
    <p className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-brand-700 px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-white">
      {text}
    </p>
  );
}

function Typing() {
  return (
    <CoachBubble>
      <span className="inline-flex items-center gap-2 text-ink-faint">
        <span className="inline-flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 animate-bounce rounded-full bg-brand-300"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </span>
        Coach đang soạn…
      </span>
    </CoachBubble>
  );
}

/** Tách câu trả lời thành chữ và marker `[n]` — chỉ số có dữ kiện mới thành nút. */
function answerParts(answer: string, citable: Set<number>) {
  const parts: ({ text: string } | { n: number })[] = [];
  let cursor = 0;
  for (const match of answer.matchAll(/\[(\d{1,3})\]/g)) {
    const n = Number(match[1]);
    if (!citable.has(n)) continue;
    parts.push({ text: answer.slice(cursor, match.index).trimEnd() });
    parts.push({ n });
    cursor = match.index + match[0].length;
  }
  parts.push({ text: answer.slice(cursor) });
  return parts;
}

function AnswerBubble({ turn }: { turn: CoachTurn }) {
  const [open, setOpen] = useState(false);
  const label = STATUS_LABEL[turn.status];
  const citable = new Set(turn.facts.map((fact) => fact.n));
  const tone =
    turn.status === 'fallback'
      ? 'brand'
      : turn.status === 'answered'
        ? 'plain'
        : 'muted';

  return (
    <CoachBubble tone={tone}>
      {label ? (
        <p className="mb-1.5 text-xs font-bold text-ink-faint">{label}</p>
      ) : null}
      <p className="whitespace-pre-wrap">
        {answerParts(turn.answer, citable).map((part, index) =>
          'n' in part ? (
            <button
              key={index}
              type="button"
              onClick={() => setOpen(true)}
              aria-label={`Nguồn số ${part.n}`}
              className="mx-0.5 inline-block rounded bg-brand-100 px-1 align-super text-[10px] leading-tight font-bold text-brand-900 hover:bg-brand-200"
            >
              {part.n}
            </button>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </p>
      {turn.facts.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
          >
            Nguồn · {turn.facts.length} dữ kiện
            <span aria-hidden className={`transition ${open ? 'rotate-180' : ''}`}>
              ▾
            </span>
          </button>
          {open ? <Sources facts={turn.facts} /> : null}
        </>
      ) : null}
    </CoachBubble>
  );
}

function Sources({ facts }: { facts: CoachFact[] }) {
  return (
    <ol className="mt-2 flex flex-col gap-2 rounded-xl bg-brand-50 p-3">
      {facts.map((fact) => (
        <li key={fact.n} className="flex gap-2 text-xs">
          <span className="h-fit rounded bg-brand-100 px-1.5 font-bold text-brand-900">
            {fact.n}
          </span>
          <span className="flex-1">
            <span className="text-ink-muted">{fact.text}</span>
            {fact.sources.length > 0 ? (
              <span className="mt-0.5 block text-ink-faint italic">
                Theo {fact.sources.join('; ')}
              </span>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Chỉ của lượt CUỐI (hoặc gợi ý mở đầu): lời mời cũ không bấm lại được. */
function NextQuestions({
  followUps,
  suggestions,
  onAsk,
}: {
  followUps: CoachEntityRef[];
  suggestions: string[];
  onAsk: (question: string) => void;
}) {
  if (followUps.length === 0 && suggestions.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {followUps.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs font-bold text-ink-faint">Hỏi tiếp về</p>
          <div className="flex flex-wrap gap-2">
            {followUps.map((entity) => (
              <span
                key={entity.id}
                className="inline-flex items-center overflow-hidden rounded-full border border-brand-200 bg-surface text-xs font-bold text-ink"
              >
                <button
                  type="button"
                  onClick={() =>
                    onAsk(`Kể cho mình về ${shortName(entity.name)}`)
                  }
                  className="inline-flex items-center gap-1.5 py-1.5 pr-2 pl-3 hover:bg-brand-50"
                >
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{
                      backgroundColor:
                        TYPE_COLORS[entity.type] ?? TYPE_COLORS.unknown,
                    }}
                  />
                  {shortName(entity.name)}
                </button>
                <Link
                  href={`/thuc-the/${encodeURIComponent(entity.id)}`}
                  aria-label={`Mở hồ sơ ${shortName(entity.name)}`}
                  className="border-l border-brand-200 px-2 py-1.5 text-brand-700 hover:bg-brand-50"
                >
                  ↗
                </Link>
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {suggestions.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs font-bold text-ink-faint">
            Bạn có thể hỏi
          </p>
          <div className="flex flex-col items-start gap-2">
            {suggestions.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => onAsk(question)}
                className="rounded-xl bg-brand-50 px-3 py-2 text-left text-sm text-brand-900 hover:bg-brand-100"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
