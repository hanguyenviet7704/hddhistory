'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  createOutputPracticeConversation,
  getOutputPracticeConversation,
  getOutputPracticeMessages,
  getOutputPracticeUsage,
  sendOutputPracticeMessage,
  type OutputPracticeConversation,
  type OutputPracticeInput,
  type OutputPracticeMessage,
  type OutputPracticeUsage,
} from '@/lib/output-practice';

import {
  summaryFlag,
  useOutputPracticeRoom,
  type OutputPracticeEvent,
} from './output-practice-room';

// Lời lấy từ `assets/i18n/vi/output_practice.yaml` của app.
const COPY = {
  assistant: 'Trợ lý',
  you: 'Bạn',
  start: 'Bắt đầu luyện tập',
  startNew: 'Bắt đầu lượt luyện tập mới',
  starting: 'Đang bắt đầu lượt luyện tập mới...',
  end: 'Kết thúc luyện tập',
  chooseNext: 'Chọn bước tiếp theo',
  thinking: 'Đang suy nghĩ...',
  placeholder: 'Nhập câu trả lời của bạn',
  empty:
    'Cuộc hội thoại đã sẵn sàng. Hãy nhắn tin hoặc chọn một gợi ý để tiếp tục luyện tập.',
  ended:
    'Bài luyện tập này đã hoàn tất. Bạn vẫn có thể xem lại nội dung, nhưng không thể gửi thêm phản hồi.',
  // Không có nút mua: hết lượt thì chỉ nói rõ và hẹn tháng sau.
  noQuota:
    'Bạn không còn lượt luyện tập nào trong tháng này. Quay lại vào tháng sau nhé.',
  connecting: 'Đang tham gia phòng luyện tập...',
  reconnect: 'Kết nối lại',
  retryMessage: 'Gửi lại',
  older: 'Tải tin nhắn cũ hơn',
  unavailable: 'Hiện chưa thể mở bài luyện tập này.',
};

type Author = 'user' | 'assistant';
type Delivery = 'confirmed' | 'sending' | 'failed';

interface Item {
  id: string;
  author: Author;
  content: string;
  type?: string;
  delivery: Delivery;
  streaming?: boolean;
}

type SendStatus = 'idle' | 'waiting' | 'streaming';

const idFor = (m: OutputPracticeMessage) => `m_${m.seq}_${m.role}`;

/** Tin nhắn API → dòng thời gian, cũ trước, bỏ tin hệ thống. */
function toItems(messages: OutputPracticeMessage[]): Item[] {
  return [...messages]
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .sort((a, b) => a.seq - b.seq)
    .map((m) => ({
      id: idFor(m),
      author: m.role as Author,
      content: m.content ?? '',
      type: m.type,
      delivery: 'confirmed' as const,
    }));
}

/** Trạng thái thật sự đang áp dụng — đúng thứ tự ưu tiên của app. */
function effectiveStatus(
  conversation: OutputPracticeConversation | null,
  liveSummaryTurn: boolean,
): string {
  const status = conversation?.status ?? 'active';
  if (status === 'finished' || status === 'conversation_limit_in_month') {
    return status;
  }
  if (liveSummaryTurn) return 'summary_decision_pending';
  return status;
}

/** Hội thoại đã sang bước mới chưa (để biết có cần chờ thêm không). */
function advanced(
  a: OutputPracticeConversation | null,
  b: OutputPracticeConversation | null,
): boolean {
  if (!a || !b) return a !== b;
  return (
    a._id !== b._id ||
    a.status !== b.status ||
    a.lastSeq !== b.lastSeq ||
    JSON.stringify(a.reply?.options ?? []) !==
      JSON.stringify(b.reply?.options ?? [])
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface OutputPracticeChatProps {
  sectionId: string;
  initialConversation: OutputPracticeConversation | null;
  initialMessages: OutputPracticeMessage[];
  initialPages: { current: number; total: number };
  initialUsage: OutputPracticeUsage | null;
}

export function OutputPracticeChat({
  sectionId,
  initialConversation,
  initialMessages,
  initialPages,
  initialUsage,
}: OutputPracticeChatProps) {
  const [conversation, setConversation] = useState(initialConversation);
  const [usage, setUsage] = useState(initialUsage);
  const [items, setItems] = useState<Item[]>(() => toItems(initialMessages));
  const [pages, setPages] = useState(initialPages);
  const [send, setSend] = useState<SendStatus>('idle');
  const [liveSummary, setLiveSummary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [failedText, setFailedText] = useState<string | null>(null);
  const [transition, setTransition] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Bản sao trong ref cho trình nghe socket (nó không chạy lại theo render).
  const sendRef = useRef<SendStatus>('idle');
  const pendingRef = useRef<{ user: string; assistant: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  const setSendStatus = (status: SendStatus) => {
    sendRef.current = status;
    setSend(status);
  };

  const conversationId = conversation?._id ?? null;

  const onEvent = useCallback((event: OutputPracticeEvent) => {
    // Chỉ nhận câu trả lời khi đang chờ một lượt; mẩu đến muộn sau khi đã
    // thay bằng tin đã lưu thì bỏ, kẻo mọc ra một bong bóng trùng.
    const pending = pendingRef.current;
    if (!pending || sendRef.current === 'idle') return;
    switch (event.type) {
      case 'stream': {
        const chunk = event.content ?? '';
        sendRef.current = 'streaming';
        setSend('streaming');
        setItems((list) => {
          const index = list.findIndex((i) => i.id === pending.assistant);
          if (index === -1) {
            return [
              ...list,
              {
                id: pending.assistant,
                author: 'assistant',
                content: chunk,
                delivery: 'confirmed',
                streaming: true,
              },
            ];
          }
          const next = [...list];
          next[index] = {
            ...next[index],
            content: next[index].content + chunk,
          };
          return next;
        });
        break;
      }
      case 'metadata_update': {
        const flag = summaryFlag(event.is_summary_turn);
        if (flag !== null) setLiveSummary(flag);
        break;
      }
      case 'end':
        setItems((list) =>
          list.map((i) =>
            i.id === pending.assistant ? { ...i, streaming: false } : i,
          ),
        );
        break;
      default:
        break;
    }
  }, []);

  const room = useOutputPracticeRoom(conversationId, onEvent);

  // Bám đáy khi có tin mới, trừ lúc người học đang cuộn lên đọc lại.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [items]);

  const refreshUsage = useCallback(async () => {
    const res = await getOutputPracticeUsage(sectionId);
    if (res.ok) setUsage(res.data);
  }, [sectionId]);

  /** Mở hội thoại mới (lần đầu, hoặc "Bắt đầu lượt luyện tập mới"). */
  async function startConversation() {
    setTransition(true);
    setError(null);
    setLiveSummary(false);
    const created = await createOutputPracticeConversation(sectionId);
    if (!created.ok) {
      // API trả 502 khi dịch vụ AI không mở được lượt (thường: không có nội
      // dung cho phần này) — nói như app thay vì "máy chủ gặp sự cố".
      setError(`${COPY.unavailable} ${created.error}`);
      setTransition(false);
      return;
    }
    const fresh = await getOutputPracticeConversation(sectionId);
    const next = fresh.ok && fresh.data ? fresh.data : created.data;
    const history = await getOutputPracticeMessages(next._id);
    stickRef.current = true;
    setConversation(next);
    setItems(history.ok ? toItems(history.data.items) : []);
    setPages(
      history.ok
        ? { current: history.data.currentPage, total: history.data.totalPages }
        : { current: 1, total: 1 },
    );
    setFailedText(null);
    setTransition(false);
    void refreshUsage();
  }

  /** Một lượt gửi: hiện ngay tin của người học, chờ trợ lý qua socket. */
  async function sendTurn(
    committed: string,
    payload: OutputPracticeInput,
    freeText: boolean,
  ) {
    if (!conversationId) return;
    const local = `p_${Date.now()}`;
    const pending = { user: local, assistant: `a_${local}` };
    pendingRef.current = pending;
    stickRef.current = true;
    setError(null);
    setFailedText(null);
    setInput('');
    setItems((list) => [
      ...list,
      {
        id: local,
        author: 'user',
        content: committed,
        type: payload.type,
        delivery: 'sending',
      },
    ]);
    setSendStatus('waiting');

    const before = conversation;
    const res = await sendOutputPracticeMessage(conversationId, payload);
    if (!res.ok) {
      setItems((list) =>
        freeText
          ? list
              .filter((i) => i.id !== pending.assistant)
              .map((i) =>
                i.id === pending.user ? { ...i, delivery: 'failed' } : i,
              )
          : list.filter(
              (i) => i.id !== pending.user && i.id !== pending.assistant,
            ),
      );
      if (freeText) setFailedText(committed);
      setError(res.error);
      pendingRef.current = null;
      setSendStatus('idle');
      return;
    }

    // Thay tin tạm bằng tin đã lưu.
    const canonical = res.data;
    const hasUser = canonical.some((m) => m.role === 'user');
    const hasAssistant = canonical.some((m) => m.role === 'assistant');
    setItems((list) => {
      const kept = list
        .filter((i) => {
          if (i.id === pending.user) return !hasUser;
          if (i.id === pending.assistant) return !hasAssistant;
          return i.delivery === 'confirmed';
        })
        .map((i) =>
          i.id === pending.user
            ? { ...i, delivery: 'confirmed' as const }
            : i.id === pending.assistant
              ? { ...i, streaming: false }
              : i,
        );
      const ids = new Set(kept.map((i) => i.id));
      return [...kept, ...toItems(canonical).filter((i) => !ids.has(i.id))];
    });

    // Bấm lựa chọn: máy chủ có thể ghi bước mới chậm hơn lúc trả lời — hỏi
    // lại vài lần như app (4 × 200ms) cho tới khi hội thoại sang bước mới.
    let next: OutputPracticeConversation | null = before;
    for (let i = 0; i < (freeText ? 1 : 4); i++) {
      const fresh = await getOutputPracticeConversation(sectionId);
      if (fresh.ok && fresh.data) next = fresh.data;
      if (freeText || advanced(before, next)) break;
      await sleep(200);
    }
    setConversation(next);
    setLiveSummary(false);
    pendingRef.current = null;
    setSendStatus('idle');
    if (!freeText) void refreshUsage();
  }

  async function loadOlder() {
    if (!conversationId || pages.current >= pages.total) return;
    setLoadingOlder(true);
    const res = await getOutputPracticeMessages(conversationId, pages.current + 1);
    setLoadingOlder(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    stickRef.current = false;
    setItems((list) => {
      const ids = new Set(list.map((i) => i.id));
      return [...toItems(res.data.items).filter((i) => !ids.has(i.id)), ...list];
    });
    setPages({ current: res.data.currentPage, total: res.data.totalPages });
  }

  const remaining = usage?.remainingInThisMonth ?? null;
  const outOfQuota = remaining !== null && remaining <= 0;

  // ---------------------------------------------------------------- intro
  if (!conversation) {
    return (
      <section className="rounded-2xl border border-hairline bg-surface p-5 md:p-8">
        <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
          Luyện tập
        </p>
        <h2 className="mt-1 text-xl font-bold text-brand-900">
          Trò chuyện để nhớ lâu hơn
        </h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-ink">
          Trợ lý sẽ hỏi bạn về nội dung vừa học. Trả lời bằng lời của chính
          bạn, chọn hướng đi tiếp theo, và nhận nhận xét ngay trong cuộc trò
          chuyện.
        </p>
        <UsageLine usage={usage} />
        {error ? <ErrorLine message={error} /> : null}
        <div className="mt-5">
          {outOfQuota ? (
            <p className="rounded-xl border border-hairline bg-surface-alt p-3 text-sm text-ink-muted">
              {COPY.noQuota}
            </p>
          ) : (
            <button
              type="button"
              className={buttonClass.primary}
              disabled={transition}
              onClick={() => void startConversation()}
            >
              {transition ? 'Đang chuẩn bị bài luyện tập...' : COPY.start}
            </button>
          )}
        </div>
      </section>
    );
  }

  // ----------------------------------------------------------------- chat
  const status = effectiveStatus(conversation, liveSummary);
  const joined = room.status === 'joined';
  const idle = send === 'idle' && !transition;
  const ended = status === 'finished' || status === 'conversation_limit_in_month';
  const canType = joined && idle && status === 'active';
  const canChip = joined && idle;

  const options =
    status === 'select_option_pending' ? (conversation.reply?.options ?? []) : [];

  const lastUser = [...items].reverse().find((i) => i.author === 'user');
  const optionUsed =
    lastUser?.type === 'select_option' &&
    options.some((o) => o.label === lastUser.content) &&
    send !== 'idle';

  return (
    <section className="flex h-[min(78vh,760px)] min-h-[480px] flex-col overflow-hidden rounded-2xl border border-hairline bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-3">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            joined
              ? 'bg-emerald-600'
              : room.status === 'error'
                ? 'bg-red-600'
                : 'bg-amber-500'
          }`}
          aria-hidden
        />
        <p className="min-w-0 flex-1 truncate text-sm text-ink-muted">
          {joined
            ? 'Đã vào phòng luyện tập'
            : room.status === 'error'
              ? room.message ?? 'Kết nối luyện tập đã bị gián đoạn.'
              : COPY.connecting}
        </p>
        {room.status === 'error' ? (
          <button type="button" className={buttonClass.ghost} onClick={room.retry}>
            {COPY.reconnect}
          </button>
        ) : null}
        {usage ? (
          <span className="text-xs font-semibold text-brand-700">
            còn {usage.remainingInThisMonth}/{usage.monthlyLimit} lượt luyện tập
          </span>
        ) : null}
      </div>

      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickRef.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-6"
        aria-live="polite"
      >
        {pages.current < pages.total ? (
          <div className="text-center">
            <button
              type="button"
              className={buttonClass.ghost}
              disabled={loadingOlder}
              onClick={() => void loadOlder()}
            >
              {COPY.older}
            </button>
          </div>
        ) : null}
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">{COPY.empty}</p>
        ) : null}
        {items.map((item) => (
          <Bubble key={item.id} item={item} />
        ))}
        {send === 'waiting' ? (
          <p className="text-sm text-ink-faint italic">{COPY.thinking}</p>
        ) : null}
        {transition ? (
          <p className="text-sm text-ink-faint italic">{COPY.starting}</p>
        ) : null}
      </div>

      <div className="border-t border-hairline px-4 py-3 md:px-6">
        {error ? (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <ErrorLine message={error} />
            {failedText && canType ? (
              <button
                type="button"
                className={buttonClass.ghost}
                onClick={() =>
                  void sendTurn(
                    failedText,
                    { type: 'message', message: failedText },
                    true,
                  )
                }
              >
                {COPY.retryMessage}
              </button>
            ) : null}
          </div>
        ) : null}

        {options.length > 0 && !optionUsed ? (
          <ChipRow label={COPY.chooseNext}>
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                title={option.description}
                disabled={!canChip}
                onClick={() =>
                  void sendTurn(
                    option.label || String(option.value),
                    { type: 'select_option', value: option.value },
                    false,
                  )
                }
                className={chipClass}
              >
                {option.label || `Lựa chọn ${option.value}`}
              </button>
            ))}
          </ChipRow>
        ) : null}

        {status === 'summary_decision_pending' ? (
          <ChipRow label={COPY.chooseNext}>
            <button
              type="button"
              disabled={!canChip}
              className={chipClass}
              onClick={() =>
                void sendTurn(
                  COPY.end,
                  { type: 'summary_decision', value: 1 },
                  false,
                )
              }
            >
              {COPY.end}
            </button>
            {outOfQuota ? null : (
              <button
                type="button"
                disabled={!canChip}
                className={chipClass}
                onClick={() => void startConversation()}
              >
                {COPY.startNew}
              </button>
            )}
          </ChipRow>
        ) : null}

        {ended ? (
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">{COPY.ended}</p>
            {outOfQuota ? (
              <p className="text-sm text-ink-muted">{COPY.noQuota}</p>
            ) : (
              <button
                type="button"
                disabled={!canChip}
                className={buttonClass.primary}
                onClick={() => void startConversation()}
              >
                {COPY.startNew}
              </button>
            )}
          </div>
        ) : (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const text = input.trim();
              if (!text || !canType) return;
              void sendTurn(text, { type: 'message', message: text }, true);
            }}
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              placeholder={COPY.placeholder}
              aria-label={COPY.placeholder}
              disabled={!canType}
              className={`${inputClass} min-h-12 resize-none disabled:opacity-60`}
            />
            <button
              type="submit"
              className={buttonClass.primary}
              disabled={!canType || !input.trim()}
            >
              Gửi
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

const chipClass =
  'rounded-full border border-brand-200 bg-surface px-3 py-1.5 text-left text-sm font-semibold text-brand-900 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50';

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-xs font-semibold text-ink-faint">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Bubble({ item }: { item: Item }) {
  const mine = item.author === 'user';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] md:max-w-[75%] ${mine ? 'text-right' : ''}`}>
        <p className="mb-0.5 text-xs font-semibold text-ink-faint">
          {mine ? COPY.you : COPY.assistant}
        </p>
        <div
          className={`rounded-2xl px-4 py-2.5 text-left leading-relaxed whitespace-pre-line ${
            mine
              ? 'bg-brand text-white'
              : 'border border-hairline bg-brand-50 text-ink'
          } ${item.delivery === 'sending' ? 'opacity-70' : ''}`}
        >
          {item.content}
          {item.streaming ? (
            <span className="ml-0.5 inline-block animate-pulse">▍</span>
          ) : null}
        </div>
        {item.delivery === 'failed' ? (
          <p className="mt-0.5 text-xs text-red-700">Chưa gửi được</p>
        ) : null}
      </div>
    </div>
  );
}

function UsageLine({ usage }: { usage: OutputPracticeUsage | null }) {
  if (!usage) return null;
  return (
    <p className="mt-3 text-sm text-ink-muted">
      {usage.remainingInThisMonth > 0 ? (
        <>
          <span className="font-semibold text-brand-900">
            còn {usage.remainingInThisMonth} lượt luyện tập
          </span>{' '}
          trong tháng này
        </>
      ) : (
        COPY.noQuota
      )}
    </p>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-2 text-sm text-red-700">
      {message}
    </p>
  );
}

