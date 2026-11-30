'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/**
 * Socket của API (socket.io, namespace mặc định). Ở máy cá nhân là chính API
 * cổng 4000; bản triển khai đặt `NEXT_PUBLIC_SOCKET_URL`.
 */
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';

/** Chờ `joinedRoom` bao lâu trước khi gửi lại `joinRoom` (một lần). */
const JOIN_RETRY_MS = 8000;
/** Số lần kết nối lại liên tiếp trước khi dừng và hỏi người học. */
const MAX_RECONNECTS = 5;

/** Một sự kiện `output-practice:event`, giữ nguyên tên trường của API. */
export interface OutputPracticeEvent {
  type: 'stream' | 'end' | 'metadata_update' | 'error' | string;
  conversationId?: string;
  content?: string;
  is_summary_turn?: unknown;
}

export type RoomStatus = 'connecting' | 'joined' | 'error';

/** Đổi payload lạ (chuỗi JSON, mảng một phần tử) thành object như app làm. */
function normalize(payload: unknown): OutputPracticeEvent | null {
  if (Array.isArray(payload)) return normalize(payload[0]);
  if (typeof payload === 'string') {
    try {
      return normalize(JSON.parse(payload));
    } catch {
      return { type: 'stream', content: payload };
    }
  }
  if (payload && typeof payload === 'object') {
    return payload as OutputPracticeEvent;
  }
  return null;
}

/** Đọc `is_summary_turn` theo đủ kiểu API có thể gửi (bool, số, chuỗi). */
export function summaryFlag(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true' || v === '1') return true;
    if (v === 'false' || v === '0') return false;
  }
  return null;
}

/**
 * Vào phòng luyện nói `conversationId` và đẩy mọi `output-practice:event` của
 * phòng đó cho `onEvent`.
 *
 * Xác thực: API chỉ đọc token ở header `Authorization` lúc bắt tay. Trình
 * duyệt chỉ gửi được header riêng qua polling, nên mở bằng polling trước rồi
 * mới nâng lên websocket (bắt tay đã xong, nâng cấp không cần header nữa).
 *
 * Token: xin `/api/socket-token` ngay trước MỖI lần kết nối, chỉ giữ trong
 * bộ nhớ. Vì thế tự kết nối lại của socket.io bị tắt — nó sẽ dùng lại header
 * cũ, mà token cũ có thể đã hết hạn trong lúc trang mở. Ta tự kết nối lại
 * (lùi dần), mỗi lần một token mới.
 */
export function useOutputPracticeRoom(
  conversationId: string | null,
  onEvent: (event: OutputPracticeEvent) => void,
): { status: RoomStatus; message: string | null; retry: () => void } {
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  const [attempt, setAttempt] = useState(0);
  const key = `${conversationId ?? ''}#${attempt}`;
  // Trạng thái gắn với khoá phòng+lần thử: đổi phòng là tự về "connecting"
  // mà không cần setState đồng bộ trong effect.
  const [room, setRoom] = useState<{
    key: string;
    status: RoomStatus;
    message: string | null;
  }>({ key: '', status: 'connecting', message: null });

  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    let socket: Socket | null = null;
    let joinTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

    const report = (status: RoomStatus, message: string | null = null) => {
      if (!cancelled) setRoom({ key, status, message });
    };

    const drop = () => {
      clearTimeout(joinTimer);
      if (socket) {
        socket.removeAllListeners();
        socket.io.removeAllListeners();
        socket.disconnect();
        socket = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      drop();
      failures += 1;
      if (failures > MAX_RECONNECTS) {
        report('error', 'Kết nối luyện tập đã bị gián đoạn.');
        return;
      }
      report('connecting');
      retryTimer = setTimeout(
        () => void open(),
        Math.min(1000 * 2 ** (failures - 1), 10000),
      );
    };

    async function open() {
      if (cancelled) return;
      let token: string;
      try {
        const res = await fetch('/api/socket-token', { cache: 'no-store' });
        if (res.status === 401) {
          report('error', 'Phiên đăng nhập đã hết. Đăng nhập lại.');
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        token = ((await res.json()) as { token: string }).token;
      } catch {
        scheduleReconnect();
        return;
      }
      if (cancelled) return;

      const s = io(SOCKET_URL, {
        transports: ['polling', 'websocket'],
        extraHeaders: { Authorization: `Bearer ${token}` },
        reconnection: false,
        forceNew: true,
        timeout: 20000,
      });
      socket = s;

      const join = () => s.emit('joinRoom', { room: conversationId });
      s.on('connect', () => {
        join();
        // Không thấy `joinedRoom` sau 8 giây thì xin vào lại đúng một lần.
        joinTimer = setTimeout(() => {
          join();
          joinTimer = setTimeout(
            () => report('error', 'Không vào được phòng luyện tập.'),
            JOIN_RETRY_MS,
          );
        }, JOIN_RETRY_MS);
      });
      s.on('joinedRoom', (payload: { room?: string } | undefined) => {
        if (payload?.room && payload.room !== conversationId) return;
        clearTimeout(joinTimer);
        failures = 0;
        report('joined');
      });
      s.on('joinRoomError', (payload: { message?: string } | undefined) => {
        clearTimeout(joinTimer);
        report('error', payload?.message || 'Không vào được phòng luyện tập.');
      });
      s.on('output-practice:event', (payload: unknown) => {
        const event = normalize(payload);
        if (!event) return;
        if (event.conversationId && event.conversationId !== conversationId) {
          return;
        }
        onEventRef.current(event);
      });
      s.on('connect_error', scheduleReconnect);
      // Máy chủ ngắt (token bị từ chối, khởi động lại) hay mất mạng: nối lại
      // với token mới. Chính ta ngắt thì thôi.
      s.on('disconnect', (reason) => {
        if (reason !== 'io client disconnect') scheduleReconnect();
      });
    }

    void open();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      if (socket?.connected) socket.emit('leaveRoom', { room: conversationId });
      drop();
    };
  }, [conversationId, key]);

  const current =
    room.key === key ? room : { status: 'connecting' as const, message: null };
  return {
    status: current.status,
    message: current.message,
    retry: () => setAttempt((n) => n + 1),
  };
}
