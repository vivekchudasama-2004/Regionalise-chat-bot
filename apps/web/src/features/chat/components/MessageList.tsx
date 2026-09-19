'use client';

/* components/chat/components/MessageList.tsx — memoised, windowed message list.
 * WHY (table items 2+3): long sessions rendered every row on each state
 * change. The list renders only the newest WINDOW (30) with a "show earlier"
 * expander — O(window) DOM nodes instead of O(session) — and memo skips
 * re-renders when unrelated parent state (composer input, drawer) changes. */

import { memo, useEffect, useRef, useState } from 'react';
import { Bot } from 'lucide-react';
import ChatMessageItem, { type ChatMessage } from './ChatMessageItem';
import { ChatErrorBanner, ChatLoadingSkeleton } from './ChatStates';

const WINDOW_SIZE = 30;

interface Props {
  sessionKey: string | null;
  messages: ChatMessage[];
  translatedContent: Record<number, string>;
  messagesLoading: boolean;
  hasSession: boolean;
  isTyping: boolean;
  isTranslating: boolean;
  error: string | null;
  onDismissError: () => void;
  playingIndex: number | null;
  ttsPaused: boolean;
  onSpeak: (index: number, text: string) => void;
  emptyState: React.ReactNode;
  dateSeparatorFor: (index: number) => string | null;
  timeLabelFor: (timestamp: number) => string;
}

function MessageList({
  sessionKey,
  messages,
  translatedContent,
  messagesLoading,
  hasSession,
  isTyping,
  isTranslating,
  error,
  onDismissError,
  playingIndex,
  ttsPaused,
  onSpeak,
  emptyState,
  dateSeparatorFor,
  timeLabelFor,
}: Props) {
  const [visibleCount, setVisibleCount] = useState(WINDOW_SIZE);
  const bottomRef = useRef<HTMLDivElement>(null);

  // New session → back to the newest window. Render-time reset via
  // previous-value state (sanctioned "derive state during render" pattern:
  // no refs in render, no setState in effects).
  const [lastSessionKey, setLastSessionKey] = useState(sessionKey);
  if (lastSessionKey !== sessionKey) {
    setLastSessionKey(sessionKey);
    if (visibleCount !== WINDOW_SIZE) setVisibleCount(WINDOW_SIZE);
  }

  // Follow the conversation tail (matches previous scrollIntoView behaviour).
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isTyping, visibleCount]);

  const hiddenCount = Math.max(messages.length - visibleCount, 0);
  const visible = hiddenCount > 0 ? messages.slice(hiddenCount) : messages;
  const baseIndex = hiddenCount;

  return (
    <>
      {error && <ChatErrorBanner message={error} onDismiss={onDismissError} />}
      {messagesLoading ? (
        <ChatLoadingSkeleton />
      ) : !hasSession || messages.length === 0 ? (
        <>{emptyState}</>
      ) : (
        <>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + WINDOW_SIZE)}
              className="convo-more"
            >
              Show earlier messages ({hiddenCount} more)
            </button>
          )}
          {visible.map((message, i) => {
            const idx = baseIndex + i;
            return (
              <ChatMessageItem
                key={`${sessionKey}-${idx}`}
                message={message}
                index={idx}
                translated={translatedContent[idx]}
                dateSeparator={dateSeparatorFor(idx)}
                timeLabel={timeLabelFor(message.timestamp)}
                isPlaying={playingIndex === idx}
                isPaused={ttsPaused}
                onSpeak={onSpeak}
              />
            );
          })}
          {isTranslating && (
            <p className="convo-date__pill" role="status" style={{ alignSelf: 'center' }}>Translating…</p>
          )}
          {isTyping && (
            <div className="convo-typing">
              <span className="convo-msg__avatar" aria-hidden="true">
                <Bot className="convo-msg__avatar-glyph" />
              </span>
              <div className="convo-typing__bubble">
                <div className="typing-indicator">
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </>
      )}
    </>
  );
}

export default memo(MessageList);
