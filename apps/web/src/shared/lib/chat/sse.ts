/**
 * Robust SSE (text/event-stream) frame parser shared by the chat trio.
 *
 * The old regional-chat loop only handled `\n\n`-separated frames with a
 * single `data:` line and silently dropped everything else. This parser:
 * - accepts `\r\n`, `\n` and lone-`\r` line endings,
 * - joins multi-line `data:` fields with `\n` (per the SSE spec),
 * - ignores `:` comment/heartbeat lines,
 * - tolerates `data: [DONE]`, bare-JSON lines and plain-text tokens.
 */

export interface SseEvent {
    token?: string;
    done?: boolean;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    sources?: any[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    raw?: any;
}

export interface SseParseResult {
    events: SseEvent[];
    /** Incomplete tail to prepend to the next chunk. */
    rest: string;
}

/**
 * Parse one decoded text chunk. Pass `rest` from the previous call back in
 * via `previousRest`. Pure function — safe to unit test.
 */
export function parseSseChunk(
    chunk: string,
    previousRest = ''
): SseParseResult {
    const text = previousRest + chunk;
    // Split on blank lines (handles \n\n, \r\n\r\n and mixed endings).
    const frames = text.split(/(?:\r\n|\n|\r){2}/);
    const rest = frames.pop() ?? '';

    const events: SseEvent[] = [];
    for (const frame of frames) {
        const event = parseSseFrame(frame);
        if (event) events.push(event);
    }
    return { events, rest };
}

/** Flush any trailing buffered text when the stream ends. */
export function flushSseRest(rest: string): SseEvent[] {
    if (!rest.trim()) return [];
    const event = parseSseFrame(rest);
    return event ? [event] : [];
}

function parseSseFrame(frame: string): SseEvent | null {
    const lines = frame.split(/\r\n|\n|\r/);
    const dataLines: string[] = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith(':')) continue; // comment / heartbeat
        if (trimmed.startsWith('data:')) {
            dataLines.push(trimmed.slice(5).trimStart());
        } else if (
            trimmed.startsWith('{') ||
            trimmed.startsWith('[') ||
            trimmed === '[DONE]'
        ) {
            // Tolerate bare JSON / [DONE] without a `data:` prefix.
            dataLines.push(trimmed);
        }
        // `event:` / `id:` / `retry:` lines are intentionally ignored.
    }

    if (dataLines.length === 0) return null;

    const payload = dataLines.join('\n');
    if (payload === '[DONE]') return { done: true };

    try {
        const parsed = JSON.parse(payload);
        if (typeof parsed === 'string') return { token: parsed };
        if (parsed && typeof parsed === 'object') {
            const event: SseEvent = { raw: parsed };
            // Common token field names across backends.
            const token =
                parsed.token ?? parsed.text ?? parsed.content ?? parsed.delta;
            if (typeof token === 'string' && token) event.token = token;
            if (parsed.done === true) event.done = true;
            if (Array.isArray(parsed.sources)) event.sources = parsed.sources;
            if (event.token !== undefined || event.done || event.sources) {
                return event;
            }
            return null;
        }
        return null;
    } catch {
        // Non-JSON payload = raw text token (some servers stream bare text).
        return { token: payload };
    }
}
