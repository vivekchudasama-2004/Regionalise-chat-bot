'use client';

/* components/chat/components/SessionList.tsx — memoised desktop session list.
 * WHY (table item 2): the session rows re-rendered on every composer
 * keystroke. Memo + stable callbacks keep the list off that render path. */

import { memo } from 'react';
import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import type { SessionMeta } from '@/shared/lib/chat/store';

interface Props {
  sessions: SessionMeta[];
  currentId: string | null;
  title: string;
  newLabel: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (e: React.MouseEvent, id: string) => void;
}

function SessionList({ sessions, currentId, title, newLabel, onSelect, onNew, onDelete }: Props) {
  return (
    <div className="sess-rail" aria-label={title}>
      <div className="sess-rail__head">
        <h2 className="sess-rail__title">{title}</h2>
        <button onClick={onNew} aria-label={newLabel} className="sess-rail__new">
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="sess-rail__list">
        {sessions.map((session) => {
          const isActive = currentId === session.$id;
          return (
            <div
              key={session.$id}
              onClick={() => onSelect(session.$id)}
              className={isActive ? 'sess-row sess-row--active' : 'sess-row'}
            >
              <MessageSquare className="sess-row__glyph" aria-hidden="true" />
              <span className="sess-row__label">{session.title}</span>
              <button
                onClick={(e) => onDelete(e, session.$id)}
                aria-label={`Delete ${session.title}`}
                className="sess-row__del"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(SessionList);
