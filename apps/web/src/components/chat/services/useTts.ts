'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

function apiBase(): string {
    return (
        process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api'
    );
}

function isAbortError(err: unknown): boolean {
    return (
        !!err &&
        typeof err === 'object' &&
        'name' in err &&
        (err as { name?: string }).name === 'AbortError'
    );
}

/**
 * Shared text-to-speech hook for the chat trio.
 *
 * Old pages created a throwaway `new Audio()` per tap with no way to stop
 * the previous clip (overlapping playback) and no pause support.
 * This keeps a single Audio element, revokes object URLs, aborts an
 * in-flight synthesis request when a new one starts, and exposes
 * pause/resume via `togglePause`.
 */
export function useTts(language: string) {
    const [playingIndex, setPlayingIndex] = useState<number | null>(null);
    const [isPaused, setIsPaused] = useState(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const objectUrlRef = useRef<string | null>(null);
    const fetchAbortRef = useRef<AbortController | null>(null);
    const languageRef = useRef(language);
    languageRef.current = language;

    const stop = useCallback(() => {
        fetchAbortRef.current?.abort();
        fetchAbortRef.current = null;
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
        setPlayingIndex(null);
        setIsPaused(false);
    }, []);

    const togglePause = useCallback(() => {
        const audio = audioRef.current;
        if (!audio || playingIndex === null) return;
        if (audio.paused) {
            void audio.play().catch(() => {});
            setIsPaused(false);
        } else {
            audio.pause();
            setIsPaused(true);
        }
    }, [playingIndex]);

    const speak = useCallback(
        async (
            text: string,
            index: number,
            onError?: (message: string) => void
        ) => {
            // Tapping the active bubble toggles pause/resume.
            if (playingIndex === index) {
                togglePause();
                return;
            }
            stop();

            const controller = new AbortController();
            fetchAbortRef.current = controller;
            setPlayingIndex(index);
            setIsPaused(false);

            try {
                const response = await fetch(`${apiBase()}/speech/tts`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        text,
                        language: languageRef.current,
                    }),
                    signal: controller.signal,
                });

                if (!response.ok) throw new Error('Text to speech failed');

                const audioBlob = await response.blob();
                if (controller.signal.aborted) return;
                const audioUrl = URL.createObjectURL(audioBlob);
                objectUrlRef.current = audioUrl;
                const audio = new Audio(audioUrl);
                audioRef.current = audio;
                audio.onended = () => {
                    if (audioRef.current === audio) stop();
                };
                audio.onerror = () => {
                    if (audioRef.current === audio) {
                        stop();
                        onError?.('Failed to play speech audio.');
                    }
                };
                await audio.play();
            } catch (err) {
                if (isAbortError(err)) return;
                console.error('TTS Error:', err);
                stop();
                onError?.('Failed to generate speech.');
            } finally {
                if (fetchAbortRef.current === controller) {
                    fetchAbortRef.current = null;
                }
            }
        },
        [playingIndex, stop, togglePause]
    );

    // Stop playback on unmount or language switch (voice would mismatch).
    useEffect(() => {
        stop();
    }, [language, stop]);

    useEffect(() => {
        return () => {
            fetchAbortRef.current?.abort();
            if (audioRef.current) audioRef.current.pause();
            if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        };
    }, []);

    return { playingIndex, isPaused, speak, stop, togglePause };
}
