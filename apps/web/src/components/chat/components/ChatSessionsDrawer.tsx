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
            className={`xl:hidden fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`}
            aria-hidden={!open}
        >
            {/* Overlay */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
                    open ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={onClose}
            />
            {/* Panel: full 375px drawer on phones, capped at 85vw */}
            <aside
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`absolute top-0 left-0 h-full w-[85vw] max-w-[375px] bg-white dark:bg-[var(--md-sys-color-night-900)] border-r border-slate-200 dark:border-white/10 shadow-2xl flex flex-col transition-transform duration-300 ${
                    open ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="p-4 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                    <h2 className="font-bold text-slate-800 dark:text-white tracking-tight">
                        {title}
                    </h2>
                    <div className="flex items-center gap-1">
                        {onNew && (
                            <button
                                onClick={() => {
                                    onNew();
                                    onClose();
                                }}
                                className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center bg-gradient-to-r from-teal-500 to-electric-blue text-white rounded-lg hover:opacity-90 transition-opacity"
                                aria-label={newChatLabel}
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                            aria-label="Close sessions"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {search && (
                    <div className="p-3 border-b border-slate-200 dark:border-white/5">
                        <input
                            type="text"
                            value={search.value}
                            onChange={(e) => search.onChange(e.target.value)}
                            placeholder={search.placeholder}
                            aria-label={search.placeholder}
                            className="w-full min-h-[44px] px-4 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
                        />
                    </div>
                )}

                <div className="flex-1 overflow-y-auto p-3 space-y-1">
                    {visible.length === 0 ? (
                        <p className="text-sm text-slate-400 text-center py-8">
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
                                className={`group flex items-center justify-between p-3 min-h-[44px] rounded-xl cursor-pointer transition-all ${
                                    currentSessionId === session.$id
                                        ? 'bg-gradient-to-r from-teal-500/10 to-blue-500/5 text-slate-900 dark:text-white border border-teal-500/20'
                                        : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-400'
                                }`}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <MessageSquare className="w-4 h-4 flex-shrink-0 text-slate-400" />
                                    <div className="flex flex-col min-w-0">
                                        <span className="truncate text-sm font-medium">
                                            {session.title}
                                        </span>
                                        {session.lastMessagePreview && (
                                            <span className="text-[10px] opacity-60 truncate">
                                                {session.lastMessagePreview}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {onDelete && (
                                    <button
                                        onClick={(e) => onDelete(e, session.$id)}
                                        className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-500 transition-colors"
                                        aria-label={`Delete ${session.title}`}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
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
