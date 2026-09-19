'use client';

/* screens/chat.tsx — thin orchestrator (table item 2).
 * WHY: this file held 12 states + all markup, so every keystroke re-rendered
 * every message row. State is split now: the composer owns its draft
 * (ChatComposer), rows are memoised (ChatMessageItem), the list renders a
 * window (MessageList), sessions list is memoised (SessionList). This file
 * keeps data + side-effects only. Failures surface as ChatErrorCode values
 * (shared/lib/chat/errors) with one friendly message each. */

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/model/auth-context';
import { useLanguage } from '@/features/chat/model/language-context';
import {
    listSessions, createSession, deleteSession as storeDeleteSession,
    loadMessages, appendMessage, updateSessionTitle,
    type SessionMeta,
} from '@/shared/lib/chat/store';
import { formatRelativeTime, isDifferentDay, formatDateSeparator } from '@/shared/lib/chat/time';
import { normalizeLanguageCode, toTranslateLang } from '@/shared/lib/chat/languages';
import { chatErrorMessage, type ChatErrorCode } from '@/shared/lib/chat/errors';
import { apiClient } from '@/shared/lib/api/client';
import { streamChatCompletion, ChatStreamError } from '@/shared/lib/api/chat-stream';
import { useTts } from '@/features/chat/services/useTts';
import CommandShell from '@/components/navigation/CommandShell';
import { Bot, PanelLeft } from 'lucide-react';
import ChatSessionsDrawer from '@/features/chat/components/ChatSessionsDrawer';
import LanguageSelector from '@/features/chat/components/LanguageSelector';
import { ChatEmptyState } from '@/features/chat/components/ChatStates';
import { type ChatMessage } from '@/features/chat/components/ChatMessageItem';
import MessageList from '@/features/chat/components/MessageList';
import ChatComposer from '@/features/chat/components/ChatComposer';
import SessionList from '@/features/chat/components/SessionList';
import toast from 'react-hot-toast';
import './chat-console.css';

function isAbortError(err: unknown): boolean {
    return !!err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError';
}

export default function ChatPage() {
    const { user, loading } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();
    const [sessions, setSessions] = useState<SessionMeta[]>([]);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [messagesLoading, setMessagesLoading] = useState(false);
    const [isTyping, setIsTyping] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const sendAbortRef = useRef<AbortController | null>(null);

    // Audio & Translation State
    const [chatLanguage, setChatLanguage] = useState('en-IN');
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const [translatedContent, setTranslatedContent] = useState<Record<number, string>>({});
    const [isTranslating, setIsTranslating] = useState(false);
    // Transcript/seeding bridge: STT results and empty-state suggestions land
    // in the composer draft without lifting input state back up.
    const [pendingTranscript, setPendingTranscript] = useState<string | null>(null);
    const { playingIndex: playingMessageIndex, isPaused: ttsPaused, speak: playTextToSpeech } = useTts(chatLanguage);

    const fail = useCallback((code: ChatErrorCode, detail?: string) => {
        setError(chatErrorMessage(code, detail));
    }, []);

    // Load sessions from Appwrite on mount
    useEffect(() => {
        if (!user) return;

        let cancelled = false;

        const fetchSessions = async () => {
            try {
                const loadedSessions = await listSessions('ai', user.uid);
                if (cancelled) return;

                setSessions(loadedSessions);

                if (loadedSessions.length > 0) {
                    setCurrentSessionId(loadedSessions[0].$id);
                } else {
                    createNewSession();
                }
            } catch (err: unknown) {
                console.error('SESSION_LOAD', err);
                if (cancelled) return;
                const e = err as { code?: number; message?: string };
                if (e.code === 400 && e.message?.includes('Index not found')) {
                    fail('INDEX_MISSING');
                } else {
                    fail('SESSION_LOAD');
                }
                if (sessions.length === 0) createNewSession();
            }
        };
        fetchSessions();

        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    // Load the active session's messages whenever it changes
    useEffect(() => {
        if (!user || !currentSessionId) return;

        let cancelled = false;
        setMessagesLoading(true);

        loadMessages('ai', currentSessionId)
            .then(loaded => {
                if (!cancelled) setMessages(loaded);
            })
            .catch(err => {
                console.error('MESSAGE_LOAD', err);
                if (!cancelled) {
                    setMessages([]);
                    fail('MESSAGE_LOAD');
                }
            })
            .finally(() => {
                if (!cancelled) setMessagesLoading(false);
            });

        return () => { cancelled = true };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, currentSessionId]);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    // Cleanup audio on unmount
    useEffect(() => {
        return () => {
            if (mediaRecorderRef.current && isRecording) {
                stopRecording();
            }
            sendAbortRef.current?.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Translate messages when language changes or session changes
    useEffect(() => {
        if (!currentSessionId || chatLanguage === 'en-IN') {
            setTranslatedContent({}); // Reset if English
            return;
        }

        if (!messagesLoading && messages.length > 0) {
            translateAllMessages(messages);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentSessionId, chatLanguage, messagesLoading]);

    const translateAllMessages = async (msgs: ChatMessage[]) => {
        setIsTranslating(true);
        try {
            const translated = await apiClient.translateTexts(
                msgs.map(m => m.content), toTranslateLang(chatLanguage),
            );
            const next: Record<number, string> = {};
            translated.forEach((text, idx) => { next[idx] = text; });
            setTranslatedContent(next);
        } catch (err) {
            console.error('TRANSLATE_FAILED', err);
            // Don't show global error for translation failure, just log it
        } finally {
            setIsTranslating(false);
        }
    };

    const createNewSession = useCallback(async () => {
        if (!user) return;

        try {
            const sessionId = await createSession('ai', {
                userId: user.uid,
                title: t('chat.new_chat'),
            });

            const newSession: SessionMeta = {
                $id: sessionId,
                title: t('chat.new_chat'),
                userId: user.uid,
                createdAt: new Date().toISOString(),
            };

            setSessions(prev => [newSession, ...prev]);
            setCurrentSessionId(sessionId);
            setMessages([]);
            setTranslatedContent({});
        } catch (error: unknown) {
            console.error('SESSION_CREATE', error);
            const e = error as { message?: string };
            fail('SESSION_CREATE', e.message);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const deleteSessionLocal = useCallback(async (e: React.MouseEvent, sessionId: string) => {
        e.stopPropagation();
        const newSessions = sessions.filter(s => s.$id !== sessionId);
        setSessions(newSessions);

        if (currentSessionId === sessionId) {
            if (newSessions.length > 0) {
                setCurrentSessionId(newSessions[0].$id);
            } else {
                createNewSession();
            }
        }

        try {
            await storeDeleteSession('ai', sessionId);
        } catch (error: unknown) {
            console.error('SESSION_DELETE', error);
            const err = error as { message?: string };
            fail('SESSION_DELETE', err.message);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sessions, currentSessionId]);

    // --- Audio Functions ---

    const startRecording = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = handleAudioUpload;
            mediaRecorder.start();
            setIsRecording(true);
        } catch (err) {
            console.error('MIC_DENIED', err);
            fail('MIC_DENIED');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            // Stop all tracks
            mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        }
         
    }, [isRecording]);

    const handleAudioUpload = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        try {
            const text = await apiClient.speechToText(audioBlob, chatLanguage);
            if (text) setPendingTranscript(text);
        } catch (err: unknown) {
            console.error('STT_FAILED', err);
            fail('STT_FAILED');
        }
    };

    const stopSending = useCallback(() => {
        sendAbortRef.current?.abort();
    }, []);

    const handleSend = useCallback(async (userMessageContent: string) => {
        if (!user || !currentSessionId) return;
        const sessionId = currentSessionId;

        setIsTyping(true);
        setError(null);

        // Abortable request: the Stop button cancels the stream mid-flight.
        const controller = new AbortController();
        sendAbortRef.current = controller;

        // 1. Add User Message Locally
        const userMessage: ChatMessage = { role: 'user', content: userMessageContent, timestamp: Date.now() };
        let currentMessages = [...messages, userMessage];

        // Optimistic UI Update
        setMessages(currentMessages);

        // First user message names the chat
        const isNewChat = messages.length === 0;
        if (isNewChat) {
            const newTitle = userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '');
            setSessions(prev => prev.map(s => (s.$id === sessionId ? { ...s, title: newTitle } : s)));
            updateSessionTitle('ai', sessionId, newTitle).catch(err =>
                console.error('Failed to update session title', err)
            );
        }

        // Sync user message (one small document per message)
        try {
            await appendMessage('ai', sessionId, user.uid, userMessage);
        } catch (error: unknown) {
            console.error('Failed to sync user message', error);
        }

        try {
            const aiResponseContent = await streamChatCompletion(userMessageContent, controller.signal);
            const aiMessage: ChatMessage = { role: 'assistant', content: aiResponseContent, timestamp: Date.now() };

            // 2. Add AI Message Locally
            currentMessages = [...currentMessages, aiMessage];
            setMessages(currentMessages);

            // Sync AI message (its own document)
            await appendMessage('ai', sessionId, user.uid, aiMessage);

            // Translate AI Response if needed
            if (chatLanguage !== 'en-IN') {
                translateMessage(aiResponseContent, currentMessages.length - 1);
            }
        } catch (error: unknown) {
            if (isAbortError(error)) {
                // User pressed Stop — keep the conversation, drop the spinner.
                return;
            }
            console.error('AI_FAILED', error);
            const code: ChatErrorCode =
                error instanceof ChatStreamError && error.status === 429 ? 'RATE_LIMITED'
                : error instanceof ChatStreamError && error.message.startsWith('Chat service is not configured') ? 'AI_CONFIG'
                : 'AI_FAILED';
            const friendly = chatErrorMessage(code);
            // Visible in the thread but NOT persisted: error rows must not
            // pollute history (they would feed future condense context).
            setMessages(prev => [...prev, { role: 'assistant', content: friendly, timestamp: Date.now() }]);
            fail(code);
            toast.error(friendly);
        } finally {
            if (sendAbortRef.current === controller) sendAbortRef.current = null;
            setIsTyping(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, currentSessionId, messages, chatLanguage]);

    // Helper to translate single message and update state
    const translateMessage = async (text: string, index: number) => {
        try {
            const [translated] = await apiClient.translateTexts([text], toTranslateLang(chatLanguage));
            if (translated) {
                setTranslatedContent(prev => ({ ...prev, [index]: translated }));
            }
        } catch (e) {
            console.error('TRANSLATE_FAILED single message', e);
        }
    };

    const onSpeak = useCallback((index: number, text: string) => {
        playTextToSpeech(text, index, setError);
    }, [playTextToSpeech]);

    const dateSeparatorFor = useCallback((idx: number): string | null => {
        const msg = messages[idx];
        if (!msg) return null;
        const prev = messages[idx - 1];
        const show = idx === 0 || (prev !== undefined && isDifferentDay(prev.timestamp, msg.timestamp));
        return show ? formatDateSeparator(msg.timestamp, () => language) : null;
    }, [messages, language]);

    const timeLabelFor = useCallback(
        (timestamp: number) => formatRelativeTime(timestamp, () => language),
        [language],
    );
    const consumeTranscript = useCallback(() => setPendingTranscript(null), []);

    const promptSuggestions = [
        t('chat.prompt.cold'),
        t('chat.prompt.sleep'),
        t('chat.prompt.bp')
    ];

    // Skeleton loading state
    if (loading) {
        return (
            <CommandShell active="/chat" title="…" eyebrow="AI chat">
                <div className="convo" aria-hidden="true">
                    <div className="convo__scroll">
                        <div className="convo-typing">
                            <div className="convo-msg__avatar" />
                            <div className="convo-typing__bubble typing-indicator">
                                <div className="typing-dot" />
                                <div className="typing-dot" />
                                <div className="typing-dot" />
                            </div>
                        </div>
                    </div>
                </div>
            </CommandShell>
        );
    }

    const currentSession = sessions.find(s => s.$id === currentSessionId);

    return (
        <CommandShell active="/chat" bleed>
            <div className="convo-layout">
                <SessionList
                    sessions={sessions}
                    currentId={currentSessionId}
                    title={t('chat.sidebar_title')}
                    newLabel={t('chat.new_chat')}
                    onSelect={setCurrentSessionId}
                    onNew={createNewSession}
                    onDelete={deleteSessionLocal}
                />

                {/* Mobile sessions drawer */}
                <ChatSessionsDrawer
                    open={drawerOpen}
                    onClose={() => setDrawerOpen(false)}
                    sessions={sessions}
                    currentSessionId={currentSessionId}
                    onSelect={setCurrentSessionId}
                    onNew={createNewSession}
                    onDelete={deleteSessionLocal}
                    title={t('chat.sidebar_title')}
                    newChatLabel={t('chat.new_chat')}
                />

                {/* Active conversation */}
                <div className="convo">
                    <header className="convo__bar">
                        <button
                            onClick={() => setDrawerOpen(true)}
                            aria-label="Open chat sessions"
                            className="convo__menu"
                        >
                            <PanelLeft className="convo__menu-glyph" aria-hidden="true" />
                        </button>
                        <span className="convo__bot" aria-hidden="true">
                            <Bot className="convo__bot-glyph" />
                        </span>
                        <div className="convo__titles">
                            <h1 className="convo__title">{currentSession?.title || t('chat.header.title')}</h1>
                            <p className="convo__status">
                                <span className="convo__status-dot" aria-hidden="true" />
                                {isTyping ? 'answering…' : t('chat.header.subtitle')}
                            </p>
                        </div>
                        <LanguageSelector
                            value={chatLanguage}
                            onChange={(code) => setChatLanguage(normalizeLanguageCode(code))}
                        />
                    </header>

                    <div className="convo__scroll">
                        <MessageList
                            sessionKey={currentSessionId}
                            messages={messages}
                            translatedContent={translatedContent}
                            messagesLoading={messagesLoading}
                            hasSession={!!currentSession}
                            isTyping={isTyping}
                            isTranslating={isTranslating}
                            error={error}
                            onDismissError={() => setError(null)}
                            playingIndex={playingMessageIndex}
                            ttsPaused={ttsPaused}
                            onSpeak={onSpeak}
                            dateSeparatorFor={dateSeparatorFor}
                            timeLabelFor={timeLabelFor}
                            emptyState={
                                <ChatEmptyState
                                    title={t('chat.welcome.title')}
                                    subtitle={t('chat.welcome.subtitle')}
                                    suggestions={promptSuggestions}
                                    onSuggestion={handleSend}
                                />
                            }
                        />
                    </div>

                    <ChatComposer
                        isTyping={isTyping}
                        isRecording={isRecording}
                        placeholder={isRecording ? 'Listening...' : t('chat.input.placeholder')}
                        sendLabel={t('chat.send')}
                        seedText={pendingTranscript}
                        onSeedConsumed={consumeTranscript}
                        onSend={handleSend}
                        onStartRecording={startRecording}
                        onStopRecording={stopRecording}
                        onStopGenerating={stopSending}
                    />
                </div>
            </div>
        </CommandShell>
    );
}
