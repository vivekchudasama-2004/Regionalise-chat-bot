'use client';

/* components/chat/components/ChatComposer.tsx — memoised composer, owns input.
 * WHY (table item 2, "move state down"): the draft text re-rendered the whole
 * chat screen on every keystroke. Input state lives here now; the parent only
 * receives the submitted text. Memo keeps mic/send buttons off the render
 * path of message-list updates. */

import { memo, useEffect, useState } from 'react';
import { ArrowUp, Mic, Square } from 'lucide-react';

interface Props {
  isTyping: boolean;
  isRecording: boolean;
  placeholder: string;
  sendLabel: string;
  /** STT transcripts / suggestion seeds land in the draft (rare updates only). */
  seedText?: string | null;
  onSeedConsumed?: () => void;
  onSend: (text: string) => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onStopGenerating: () => void;
}

function ChatComposer({
  isTyping,
  isRecording,
  placeholder,
  sendLabel,
  seedText,
  onSeedConsumed,
  onSend,
  onStartRecording,
  onStopRecording,
  onStopGenerating,
}: Props) {
  const [input, setInput] = useState('');

  // Seed the draft when a new seedText arrives — render-time sync via
  // previous-value state (sanctioned "derive state during render" pattern:
  // no refs in render, no setState in effects). The effect below only
  // notifies the parent (no setState of this component), so no cascade.
  const [lastSeed, setLastSeed] = useState<string | null>(null);
  if (seedText && lastSeed !== seedText) {
    setLastSeed(seedText);
    if (input !== seedText) setInput(seedText);
  }
  useEffect(() => {
    if (seedText && lastSeed === seedText) onSeedConsumed?.();
  }, [seedText, lastSeed, onSeedConsumed]);

  // Backend caps chat text at 1000 chars — enforce the same limit here
  // so users get instant feedback instead of a 422 after send.
  const CHAT_MAX_CHARS = 1000;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim().slice(0, CHAT_MAX_CHARS);
    if (!text || isTyping) return;
    setInput('');
    onSend(text);
  };

  // Draft stays local: empty-state suggestions call onSend directly
  // from the parent, so the composer never needs external seeding.

  return (
    <div className="convo-dock">
      <div className="convo-dock__inner">
        <button
          type="button"
          onClick={isRecording ? onStopRecording : onStartRecording}
          className={isRecording ? 'convo-mic convo-mic--live' : 'convo-mic'}
          title={isRecording ? 'Stop Recording' : 'Start Recording'}
          aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
        >
          {isRecording ? (
            <Square className="convo-mic__glyph fill-current" aria-hidden="true" />
          ) : (
            <Mic className="convo-mic__glyph" aria-hidden="true" />
          )}
        </button>

        <form onSubmit={submit} className="convo-form">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, CHAT_MAX_CHARS))}
            placeholder={isRecording ? 'Listening...' : placeholder}
            className="convo-field"
            disabled={isTyping || isRecording}
            aria-label={placeholder}
            maxLength={CHAT_MAX_CHARS}
          />
          {isTyping ? (
            <button
              type="button"
              onClick={onStopGenerating}
              className="convo-send"
              aria-label="Stop generating"
            >
              <Square className="convo-send__glyph fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="convo-send"
              aria-label={sendLabel}
            >
              <ArrowUp className="convo-send__glyph" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export default memo(ChatComposer);
