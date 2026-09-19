'use client';

/* features/landing/components/ProductMock/ProductMock.tsx — interactive demo
 * console (v3).
 * WHY: the hero visual is a working miniature, not a screenshot: type and
 * send, get an honest demo reply. Seeded with one illustrative exchange
 * (clearly demo content, never medical advice), then a rotating set of
 * demo replies that always point at the real chat. aria-live announces new
 * turns; typing indicator is CSS dots (static under reduced-motion). */

import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUp, FlaskConical } from 'lucide-react';
import './ProductMock.css';

interface DemoMessage {
  role: 'user' | 'ai';
  text: string;
}

const SEED: DemoMessage[] = [
  { role: 'user', text: 'My HbA1c came back 7.2 — should I worry?' },
  {
    role: 'ai',
    text: '7.2% is above the target range for most adults. Confirm with your doctor — and I found 3 physicians near you.',
  },
];

const DEMO_REPLIES = [
  'Demo mode: I break lab markers into plain words with watch / flagged states — then find care nearby.',
  'Demo mode: reports become structured, exportable readings. Nothing you type here leaves this page.',
  'Demo mode: I speak 9 languages and keep context per session. The live version is one click away.',
];

const MAX_TURNS = 12;

export default function ProductMock() {
  const [messages, setMessages] = useState<DemoMessage[]>(SEED);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [replyIndex, setReplyIndex] = useState(0);
  const feedRef = useRef<HTMLOListElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [messages, typing]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || typing) return;
    setDraft('');
    setMessages((prev) =>
      [...prev, { role: 'user', text } as DemoMessage].slice(-MAX_TURNS)
    );
    setTyping(true);
    const reply = DEMO_REPLIES[replyIndex % DEMO_REPLIES.length];
    timerRef.current = setTimeout(() => {
      setTyping(false);
      setMessages((prev) =>
        [...prev, { role: 'ai', text: reply } as DemoMessage].slice(-MAX_TURNS)
      );
      setReplyIndex((i) => i + 1);
    }, 900);
  };

  return (
    <div className="pmock" role="region" aria-label="Interactive demo of a Health AI chat">
      <div className="pmock__chrome" aria-hidden="true">
        <span className="pmock__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="pmock__url">health-ai / chat</span>
        <span className="pmock__live">live demo</span>
      </div>
      <ol ref={feedRef} className="pmock__feed" aria-live="polite" aria-label="Demo conversation">
        {messages.map((msg, i) =>
          msg.role === 'user' ? (
            <li key={i} className="pmock__turn pmock__turn--user">
              <p>{msg.text}</p>
            </li>
          ) : (
            <li key={i} className="pmock__turn pmock__turn--ai">
              {i < 2 && (
                <p className="pmock__ai-head">
                  <Activity className="pmock__ai-icon" aria-hidden="true" />
                  Health AI
                </p>
              )}
              <p>{msg.text}</p>
            </li>
          )
        )}
        {typing && (
          <li className="pmock__turn pmock__turn--ai" aria-label="Health AI is typing">
            <span className="pmock__typing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </li>
        )}
      </ol>
      <ul className="pmock__markers" aria-label="Example flagged markers">
        <li>
          <FlaskConical className="pmock__marker-icon" aria-hidden="true" />
          <span>
            <strong>HbA1c 7.2%</strong> — above target
          </span>
          <em>flagged</em>
        </li>
        <li>
          <FlaskConical className="pmock__marker-icon" aria-hidden="true" />
          <span>
            <strong>Fasting glucose 118</strong> — borderline
          </span>
          <em>watch</em>
        </li>
      </ul>
      <a href="/chat" className="pmock__continue">
        Continue in the real chat
        <span className="pmock__continue-arrow" aria-hidden="true">
          →
        </span>
      </a>
      <form className="pmock__composer" onSubmit={send}>
        <label htmlFor="pmock-input" className="pmock__label">
          Try the demo
        </label>
        <input
          id="pmock-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask a follow-up…"
          autoComplete="off"
          maxLength={200}
          className="pmock__field"
        />
        <button
          type="submit"
          className="pmock__send"
          disabled={!draft.trim() || typing}
          aria-label="Send demo message"
        >
          <ArrowUp className="pmock__send-icon" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
