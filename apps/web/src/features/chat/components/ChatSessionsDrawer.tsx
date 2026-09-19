'use client';

import { useEffect } from 'react';
import { MessageSquare, Plus, Trash2, X } from 'lucide-react';

export interface DrawerSession {
    $id: string;
    title: string;
    lastMessagePreview?: string;
}

interface ChatSessionsDrawerProps {
    open: boolean;
    onClose: () => void;
    sessions: DrawerSession[];
    currentSessionId: string | null;
    onSelect: (sessionId: string) => void;
    /** Omitted when the drawer lists non-session items (e.g. documents). */
    onNew?: () => void;
    onDelete?: (e: React.MouseEvent, sessionId: string) => void;
    title: string;
    newChatLabel?: string;
    search?: {
        value: string;
        onChange: (value: string) => void;
        placeholder: string;
    };
}

/**
 * Mobile sessions drawer shared by the chat trio.
 * Desktop keeps the inline sidebar; on <xl screens this 375px-max drawer
 * (85vw on a 375px phone) is the only way to reach past sessions.
 */
export default function ChatSessionsDrawer({
    open,
    onClose,
    sessions,
    currentSessionId,
    onSelect,
    onNew,
    onDelete,
    title,
    newChatLabel = 'New chat',
    search,
}: ChatSessionsDrawerProps) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const visible = search?.value.trim()
        ? sessions.filter(
              (s) =>
                  s.title
                      .toLowerCase()
                      .includes(search.value.trim().toLowerCase()) ||
                  (s.lastMessagePreview || '')
                      .toLowerCase()
                      .includes(search.value.trim().toLowerCase())
          )
        : sessions;

    return (
        <div
            className={open ? 'sess-drawer sess-drawer--open' : 'sess-drawer'}
            aria-hidden={!open}
        >
            {/* Overlay */}
            <div className="sess-drawer__scrim" onClick={onClose} />
            {/* Panel: console drawer on phones */}
            <aside
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="sess-drawer__panel"
            >
                <div className="sess-drawer__head">
                    <h2 className="sess-drawer__title">{title}</h2>
                    {onNew && (
                        <button
                            onClick={() => {
                                onNew();
                                onClose();
                            }}
                            className="sess-rail__new"
                            aria-label={newChatLabel}
                        >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        className="convo__menu"
                        aria-label="Close sessions"
                    >
                        <X className="convo__menu-glyph" aria-hidden="true" />
                    </button>
                </div>

                {search && (
                    <div className="sess-drawer__search">
                        <input
                            type="text"
                            value={search.value}
                            onChange={(e) => search.onChange(e.target.value)}
                            placeholder={search.placeholder}
                            aria-label={search.placeholder}
                            className="sess-drawer__field"
                        />
                    </div>
                )}

                <div className="sess-rail__list">
                    {visible.length === 0 ? (
                        <p className="sess-drawer__empty">
                            {search?.value ? 'No sessions match.' : 'No sessions yet.'}
                        </p>
                    ) : (
                        visible.map((session) => (
                            <div
                                key={session.$id}
                                onClick={() => {
                                    onSelect(session.$id);
                                    onClose();
                                }}
                                className={
                                    currentSessionId === session.$id
                                        ? 'sess-row sess-row--active'
                                        : 'sess-row'
                                }
                            >
                                <MessageSquare className="sess-row__glyph" aria-hidden="true" />
                                <div className="sess-row__text">
                                    <span className="sess-row__label">{session.title}</span>
                                    {session.lastMessagePreview && (
                                        <span className="sess-row__preview">
                                            {session.lastMessagePreview}
                                        </span>
                                    )}
                                </div>
                                {onDelete && (
                                    <button
                                        onClick={(e) => onDelete(e, session.$id)}
                                        className="sess-row__del"
                                        aria-label={`Delete ${session.title}`}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </aside>
        </div>
    );
}
