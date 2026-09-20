/* shared/lib/chat/errors.ts — structured chat error codes (table item 10).
 * WHY: generic strings ("Could not connect to AI") can't be translated,
 * counted, or distinguished in logs. Every failure maps to exactly one code;
 * UI renders the friendly message, telemetry logs the code. */

export type ChatErrorCode =
  | 'NETWORK'
  | 'RATE_LIMITED'
  | 'SESSION_CREATE'
  | 'SESSION_DELETE'
  | 'SESSION_LOAD'
  | 'MESSAGE_LOAD'
  | 'MIC_DENIED'
  | 'STT_FAILED'
  | 'AI_CONFIG'
  | 'AI_FAILED'
  | 'INDEX_MISSING';

const MESSAGES: Record<ChatErrorCode, string> = {
  NETWORK: 'No connection. Check your internet and try again.',
  RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
  SESSION_CREATE: 'Could not start a new chat. Please try again.',
  SESSION_DELETE: 'Could not delete this chat. Please try again.',
  SESSION_LOAD: 'Could not load your chats. Starting a fresh chat.',
  MESSAGE_LOAD: 'Could not load messages for this chat. Please try again.',
  MIC_DENIED: 'Microphone blocked. Allow microphone access to use voice input.',
  STT_FAILED: 'Could not transcribe your voice. Please try again or type instead.',
  AI_CONFIG: 'Chat service is not configured. Please try again later.',
  AI_FAILED: 'The assistant could not reply. Please try again.',
  INDEX_MISSING:
    "Database setup incomplete: create indexes for 'userId' and 'createdAt' on 'ai_chats' in the Appwrite console.",
};

/** Friendly message for a code, with optional technical detail appended. */
export function chatErrorMessage(code: ChatErrorCode, detail?: string): string {
  const base = MESSAGES[code];
  return detail ? `${base} (${detail})` : base;
}

/** Classify an HTTP status into a code (429 → RATE_LIMITED, else NETWORK). */
export function httpErrorCode(status: number): ChatErrorCode {
  return status === 429 ? 'RATE_LIMITED' : 'NETWORK';
}
