'use client';

/* components/chat/components/ChatMessageItem.tsx — one memoised message row.
 * WHY (table item 2): the chat screen re-rendered every row on each keystroke
 * (input state lived next to the list). A memo row re-renders only when its
 * own message, translation, or playback state changes. */

import { memo } from 'react';
import { Bot, Volume2, Pause } from 'lucide-react';
import MessageRenderer from '@/features/chat/components/MessageRenderer';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface Props {
  message: ChatMessage;
  index: number;
  translated?: string;
  dateSeparator: string | null;
  timeLabel: string;
  isPlaying: boolean;
  isPaused: boolean;
  onSpeak: (index: number, text: string) => void;
}

function ChatMessageItem({
  message,
  index,
  translated,
  dateSeparator,
  timeLabel,
  isPlaying,
  isPaused,
  onSpeak,
}: Props) {
  const text = translated || message.content;
  const isUser = message.role === 'user';
  return (
    <div>
      {dateSeparator && (
        <div className="convo-date">
          <span className="convo-date__pill">{dateSeparator}</span>
        </div>
      )}
      <div className={isUser ? 'convo-msg convo-msg--user' : 'convo-msg convo-msg--ai'}>
        {!isUser && (
          <span className="convo-msg__avatar" aria-hidden="true">
            <Bot className="convo-msg__avatar-glyph" />
          </span>
        )}
        <div className="convo-msg__col">
          <div className="convo-msg__bubble">
            {isUser ? (
              <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>
            ) : (
              <MessageRenderer content={text} />
            )}
          </div>
          <span className="convo-msg__time">{timeLabel}</span>
        </div>
        <button
          onClick={() => onSpeak(index, text)}
          className={isPlaying ? 'convo-speak convo-speak--playing' : 'convo-speak'}
          title={isPlaying ? (isPaused ? 'Resume reading' : 'Pause reading') : 'Read aloud'}
          aria-label={isPlaying ? (isPaused ? 'Resume reading message' : 'Pause reading message') : 'Read message aloud'}
        >
          {isPlaying && !isPaused ? (
            <Pause className="convo-speak__glyph animate-pulse" aria-hidden="true" />
          ) : (
            <Volume2 className={`convo-speak__glyph ${isPlaying ? 'animate-pulse' : ''}`} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export default memo(ChatMessageItem);
