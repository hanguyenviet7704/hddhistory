'use client';

import { useState, useTransition } from 'react';

import { buttonClass, inputClass } from '@/components/ui-classes';
import {
  createVideoNote,
  deleteVideoNote,
  updateVideoNote,
} from '@/lib/actions/video-lesson';
import type { VideoNote } from '@/lib/video-lesson';
import {
  formatSecond,
  noteContentFromText,
  notePlainText,
} from '@/lib/video-notes';

/** Ghi chú theo mốc giây; bấm mốc để tua video tới đó. */
export function VideoNotes({
  scope,
  initialNotes,
  currentSecond,
  onSeek,
}: {
  scope: { courseId: string; nodeId: string; lessonId: string };
  initialNotes: VideoNote[];
  currentSecond: number;
  onSeek: (second: number) => void;
}) {
  const [notes, setNotes] = useState(() => sortNotes(initialNotes));
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<VideoNote | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  // Mốc của ghi chú mới chốt lúc mở ô viết, không trôi theo video đang chạy.
  const [draftSecond, setDraftSecond] = useState(0);

  function openEditor(note?: VideoNote) {
    setError('');
    setEditing(note ?? null);
    setDraft(note ? notePlainText(note.content) : '');
    setDraftSecond(note?.atSecond ?? Math.floor(currentSecond));
    setOpen(true);
  }

  function save() {
    const content = noteContentFromText(draft);
    start(async () => {
      const result = editing
        ? await updateVideoNote(editing.id, content)
        : await createVideoNote({ ...scope, content, atSecond: draftSecond });
      if (!result.ok) return setError(result.error);
      setNotes((list) =>
        sortNotes([...list.filter((n) => n.id !== result.data.id), result.data]),
      );
      setOpen(false);
      setDraft('');
      setEditing(null);
    });
  }

  function remove(id: string) {
    start(async () => {
      const result = await deleteVideoNote(id);
      if (!result.ok) return setError(result.error);
      setNotes((list) => list.filter((n) => n.id !== id));
      setConfirmDelete(null);
    });
  }

  return (
    <section className="rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">Ghi chú</h2>
        {!open ? (
          <button type="button" className={buttonClass.ghost} onClick={() => openEditor()}>
            + Thêm ghi chú
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-semibold text-brand-700">
            Tại {formatSecond(draftSecond)}
          </p>
          <textarea
            autoFocus
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Viết ghi chú của bạn tại đây..."
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass.primary}
              disabled={pending || !draft.trim()}
              onClick={save}
            >
              Lưu ghi chú
            </button>
            <button
              type="button"
              className={buttonClass.secondary}
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Huỷ
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {notes.length === 0 && !open ? (
        <p className="mt-3 text-sm text-ink-muted">
          Nhấn &quot;Thêm ghi chú&quot; để tạo ghi chú đầu tiên
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-hairline">
          {notes.map((note) => (
            <li key={note.id} className="py-3">
              <div className="flex items-start gap-3">
                {typeof note.atSecond === 'number' ? (
                  <button
                    type="button"
                    onClick={() => onSeek(note.atSecond ?? 0)}
                    className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 font-mono text-xs font-semibold text-brand-800 hover:bg-brand-100"
                    aria-label={`Tua tới ${formatSecond(note.atSecond)}`}
                  >
                    {formatSecond(note.atSecond)}
                  </button>
                ) : null}
                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm text-ink">
                  {notePlainText(note.content)}
                </p>
              </div>
              {confirmDelete === note.id ? (
                <div className="mt-2 rounded-xl bg-brand-50 p-3 text-sm">
                  <p className="font-semibold text-ink">Xóa ghi chú này?</p>
                  <p className="text-ink-muted">Ghi chú này sẽ bị xóa khỏi bài học này.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className={buttonClass.danger} disabled={pending} onClick={() => remove(note.id)}>
                      Xóa ghi chú
                    </button>
                    <button type="button" className={buttonClass.secondary} onClick={() => setConfirmDelete(null)}>
                      Giữ lại
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex gap-1 pl-0">
                  <button type="button" className={buttonClass.ghost} onClick={() => openEditor(note)}>
                    Sửa ghi chú
                  </button>
                  <button type="button" className={buttonClass.ghost} onClick={() => setConfirmDelete(note.id)}>
                    Xóa
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function sortNotes(list: VideoNote[]): VideoNote[] {
  return [...list].sort((a, b) => (a.atSecond ?? 0) - (b.atSecond ?? 0));
}
