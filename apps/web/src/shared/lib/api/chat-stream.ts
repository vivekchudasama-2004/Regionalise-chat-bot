/* shared/lib/api/chat-stream.ts — typed streaming chat helper (table item 11).
 * WHY: the Lightning SSE read-loop lived inline in the chat screen with raw
 * fetch. One typed helper owns the endpoint map + stream parsing; screens
 * only pass the message and cancellation signal. */

const LIGHTNING_API_URL = process.env.NEXT_PUBLIC_LIGHTNING_API_URL || '';

export class ChatStreamError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/** POST to the streaming chat endpoint and concatenate the full reply. */
export async function streamChatCompletion(
  message: string,
  signal: AbortSignal,
): Promise<string> {
  if (!LIGHTNING_API_URL) {
    throw new ChatStreamError(
      'Chat service is not configured (missing NEXT_PUBLIC_LIGHTNING_API_URL)',
    );
  }
  const response = await fetch(`${LIGHTNING_API_URL}/api/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal,
  });
  if (!response.ok) throw new ChatStreamError(`AI Error: ${response.status}`, response.status);
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let out = '';
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out += decoder.decode(value, { stream: true });
    }
  }
  return out;
}
