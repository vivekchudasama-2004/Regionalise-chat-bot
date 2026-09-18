'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/model/auth-context';
import { useLanguage } from '@/components/chat/model/language-context';
import {
    listSessions, createSession, deleteSession as storeDeleteSession,
    loadMessages, appendMessage, updateSessionTitle,
    type SessionMeta,
} from '@/shared/lib/chat/store';
import { formatRelativeTime, isDifferentDay, formatDateSeparator } from '@/shared/lib/chat/time';
import { normalizeLanguageCode, toTranslateLang } from '@/shared/lib/chat/languages';
import { useTts } from '@/components/chat/services/useTts';
import Sidebar from '@/layout/Sidebar';
import { Send, Bot, User, Plus, Trash2, MessageSquare, Mic, Square, Volume2, Pause, PanelLeft, StopCircle } from 'lucide-react';
import MessageRenderer from '@/components/chat/components/MessageRenderer';
import ChatSessionsDrawer from '@/components/chat/components/ChatSessionsDrawer';
import LanguageSelector from '@/components/chat/components/LanguageSelector';
import { ChatErrorBanner, ChatLoadingSkeleton, ChatEmptyState } from '@/components/chat/components/ChatStates';
import toast from 'react-hot-toast';
import { SkeletonChatMessage } from '@/shared/components/Skeleton';

interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
}

function apiBase(): string {
    return process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';
}

function isAbortError(err: unknown): boolean {
    return !!err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError';
}

export default function ChatPage() {
    const { user, loading } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();
    const [sessions, setSessions] = useState<SessionMeta[]>([]);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [messagesLoading, setMessagesLoading] = useState(false);
    const [input, setInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const sendAbortRef = useRef<AbortController | null>(null);

    // Audio & Translation State
    const [chatLanguage, setChatLanguage] = useState('en-IN');
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const [translatedContent, setTranslatedContent] = useState<Record<number, string>>({});
    const [isTranslating, setIsTranslating] = useState(false);
    const { playingIndex: playingMessageIndex, isPaused: ttsPaused, speak: playTextToSpeech } = useTts(chatLanguage);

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
                console.error("Failed to load sessions from DB", err);
                if (cancelled) return;
                const e = err as { code?: number; message?: string };
                if (e.code === 400 && e.message?.includes('Index not found')) {
                    setError("Database Error: Missing Index. Please create indexes for 'userId' and 'createdAt' in Appwrite Console for 'ai_chats'.");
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
                console.error("Failed to load messages", err);
                if (!cancelled) {
                    setMessages([]);
                    setError('Could not load messages for this chat. Please try again.');
                }
            })
            .finally(() => {
                if (!cancelled) setMessagesLoading(false);
            });

        return () => { cancelled = true; };
    }, [user, currentSessionId]);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sessions, currentSessionId, translatedContent]);

    // Cleanup audio URL on unmount if needed (not strictly used here but good practice)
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

    const translateAllMessages = async (messages: Message[]) => {
        setIsTranslating(true);
        const textsToTranslate = messages.map(m => m.content);

        try {
            const response = await fetch(`${apiBase()}/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: textsToTranslate, target_lang: toTranslateLang(chatLanguage) })
            });

            if (!response.ok) throw new Error('Translation failed');

            const data = await response.json();
            const translations = data.translated_texts;

            const newTranslations: Record<number, string> = {};
            translations.forEach((text: string, idx: number) => {
                newTranslations[idx] = text;
            });

            setTranslatedContent(newTranslations);
        } catch (err) {
            console.error("Translation error:", err);
            // Don't show global error for translation failure, just log it
        } finally {
            setIsTranslating(false);
        }
    };

    const createNewSession = async () => {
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
            console.error("Failed to create session in DB", error);
            const e = error as { message?: string };
            setError(`Failed to create chat session: ${e.message || 'Unknown DB error'}`);
        }
    };

    const deleteSessionLocal = async (e: React.MouseEvent, sessionId: string) => {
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
            console.error("Failed to delete session from DB", error);
            const e = error as { message?: string };
            setError(`Failed to delete session: ${e.message || 'Unknown DB error'}`);
        }
    };

    // --- Audio Functions ---

    const startRecording = async () => {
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
            console.error('Error accessing microphone:', err);
            setError('Could not access microphone.');
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            // Stop all tracks
            mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        }
    };

    const handleAudioUpload = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' }); // Chrome records webm
        const formData = new FormData();
        formData.append('file', audioBlob, 'recording.webm');
        formData.append('language', chatLanguage);

        try {
            const response = await fetch(`${apiBase()}/speech/stt`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) throw new Error('Speech to text failed');

            const data = await response.json();
            if (data.text) {
                setInput(data.text);
            }
        } catch (err: unknown) {
            console.error('STT Error:', err);
            setError('Failed to transcribe audio.');
        }
    };

    const stopSending = () => {
        sendAbortRef.current?.abort();
    };


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !user || !currentSessionId) return;

        const userMessageContent = input.trim();
        const sessionId = currentSessionId;
        setInput('');
        setIsTyping(true);
        setError(null);

        // Abortable request: the Stop button cancels the stream mid-flight.
        const controller = new AbortController();
        sendAbortRef.current = controller;

        // 1. Add User Message Locally
        const userMessage: Message = { role: 'user', content: userMessageContent, timestamp: Date.now() };
        let currentMessages = [...messages, userMessage];

        // Optimistic UI Update
        setMessages(currentMessages);

        // First user message names the chat
        const isNewChat = messages.length === 0;
        if (isNewChat) {
            const newTitle = userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '');
            setSessions(prev => prev.map(s => (s.$id === sessionId ? { ...s, title: newTitle } : s)));
            updateSessionTitle('ai', sessionId, newTitle).catch(err =>
                console.error("Failed to update session title", err)
            );
        }

        // Sync user message (one small document per message)
        try {
            await appendMessage('ai', sessionId, user.uid, userMessage);
        } catch (error: unknown) {
            console.error("Failed to sync user message", error);
        }

        // Call Lightning AI
        const lightningApiUrl = process.env.NEXT_PUBLIC_LIGHTNING_API_URL;

        try {
            if (!lightningApiUrl) throw new Error('Lightning AI URL not configured');

            const response = await fetch(`${lightningApiUrl}/api/chat/stream`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userMessageContent }),
                signal: controller.signal,
            });

            if (!response.ok) throw new Error(`AI Error: ${response.status}`);

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let aiResponseContent = '';

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    const chunk = decoder.decode(value, { stream: true });
                    aiResponseContent += chunk;
                }
            }

            const aiMessage: Message = { role: 'assistant', content: aiResponseContent, timestamp: Date.now() };

            // 2. Add AI Message Locally
            currentMessages = [...currentMessages, aiMessage];

            // Update UI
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
            console.error('AI Error:', error);
            const e = error as { message?: string };
            const errorMessageContent = `Error: ${e.message || 'Could not connect to AI'}`;
            const errorMessage: Message = { role: 'assistant', content: errorMessageContent, timestamp: Date.now() };

            setMessages(prev => [...prev, errorMessage]);
            appendMessage('ai', sessionId, user.uid, errorMessage).catch(() => {});
            toast.error(e.message || 'Could not connect to AI');
        } finally {
            if (sendAbortRef.current === controller) sendAbortRef.current = null;
            setIsTyping(false);
        }
    };

    // Helper to translate single message and update state
    const translateMessage = async (text: string, index: number) => {
        try {
            const response = await fetch(`${apiBase()}/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: [text], target_lang: toTranslateLang(chatLanguage) })
            });

            if (response.ok) {
                const data = await response.json();
                if (data.translated_texts && data.translated_texts[0]) {
                    setTranslatedContent(prev => ({ ...prev, [index]: data.translated_texts[0] }));
                }
            }
        } catch (e) {
            console.error("Single msg translation failed", e);
        }
    };

    const promptSuggestions = [
        t('chat.prompt.cold'),
        t('chat.prompt.sleep'),
        t('chat.prompt.bp')
    ];

    // Skeleton loading state
    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 dark:bg-[var(--md-sys-color-night-950)] flex transition-colors duration-500">
                <Sidebar />
                <main id="main-content" className="lg:pl-64 flex-1 flex h-dvh bg-grid-pattern pt-16 lg:pt-0 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
                    <div className="flex-1 flex flex-col">
                        <header className="px-4 sm:px-6 py-4 bg-white/80 dark:bg-[var(--md-sys-color-night-900)]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 animate-pulse" />
                                <div className="space-y-2">
                                    <div className="h-4 w-32 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                    <div className="h-3 w-24 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                </div>
                            </div>
                        </header>
                        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6">
                            <SkeletonChatMessage />
                            <SkeletonChatMessage isUser />
                            <SkeletonChatMessage />
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    const currentSession = sessions.find(s => s.$id === currentSessionId);

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[var(--md-sys-color-night-950)] flex transition-colors duration-500">
            <Sidebar />

            <main id="main-content" className="lg:pl-64 flex-1 flex h-screen bg-grid-pattern pt-16 lg:pt-0 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
                {/* Left: Chat Sessions List (desktop) */}
                <div className="w-72 border-r border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-[var(--md-sys-color-night-900)]/50 backdrop-blur-xl hidden xl:flex flex-col">
                    <div className="p-4 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                        <h2 className="font-bold text-slate-800 dark:text-white tracking-tight">{t('chat.sidebar_title')}</h2>
                        <button
                            onClick={createNewSession}
                            aria-label={t('chat.new_chat')}
                            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center bg-[var(--md-sys-color-primary-ink)] text-[var(--md-sys-color-on-primary)] rounded-lg hover:opacity-90 transition-colors shadow-lg shadow-teal-500/20"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-1">
                        {sessions.map(session => (
                            <div
                                key={session.$id}
                                onClick={() => setCurrentSessionId(session.$id)}
                                className={`
                                    group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all
                                    ${currentSessionId === session.$id
                                        ? 'bg-gradient-to-r from-teal-500/10 to-blue-500/5 text-slate-900 dark:text-white border border-teal-500/20'
                                        : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}
                                `}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <MessageSquare className={`w-4 h-4 flex-shrink-0 ${currentSessionId === session.$id ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`} />
                                    <span className="truncate text-sm font-medium">{session.title}</span>
                                </div>
                                <button
                                    onClick={(e) => deleteSessionLocal(e, session.$id)}
                                    aria-label={`Delete ${session.title}`}
                                    className="opacity-0 group-hover:opacity-100 p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-500 transition-all"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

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

                {/* Right: Active Chat */}
                <div className="flex-1 flex flex-col min-w-0">
                    {/* Header */}
                    <header className="px-4 sm:px-6 py-4 bg-white/80 dark:bg-[var(--md-sys-color-night-900)]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 flex items-center justify-between sticky top-0 z-10">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                onClick={() => setDrawerOpen(true)}
                                aria-label="Open chat sessions"
                                className="xl:hidden p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                            >
                                <PanelLeft className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                            </button>
                            <div className="w-10 h-10 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center flex-shrink-0">
                                <Bot className="w-5 h-5 text-white" />
                            </div>
                            <div className="min-w-0">
                                <h1 className="font-semibold text-slate-900 dark:text-white truncate">{currentSession?.title || t('chat.header.title')}</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{t('chat.header.subtitle')}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <LanguageSelector
                                value={chatLanguage}
                                onChange={(code) => setChatLanguage(normalizeLanguageCode(code))}
                            />
                        </div>
                    </header>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                        {error && (
                            <ChatErrorBanner message={error} onDismiss={() => setError(null)} />
                        )}

                        {messagesLoading ? (
                            <ChatLoadingSkeleton />
                        ) : (!currentSession || messages.length === 0) ? (
                            <ChatEmptyState
                                title={t('chat.welcome.title')}
                                subtitle={t('chat.welcome.subtitle')}
                                suggestions={promptSuggestions}
                                onSuggestion={setInput}
                            />
                        ) : (
                            <>
                                {messages.map((message, idx) => {
                                    const prevMessage = messages[idx - 1];
                                    const showDateSeparator = idx === 0 || (prevMessage && isDifferentDay(prevMessage.timestamp, message.timestamp));

                                    return (
                                        <div key={idx}>
                                            {showDateSeparator && (
                                                <div className="flex items-center justify-center my-6">
                                                    <div className="flex items-center gap-2 px-4 py-1.5 bg-slate-100 dark:bg-white/5 rounded-full">
                                                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                            {formatDateSeparator(message.timestamp, () => language)}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                            <div className={`flex gap-3 sm:gap-4 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                                {message.role === 'assistant' && (
                                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 border border-teal-100 dark:border-white/10 flex items-center justify-center flex-shrink-0">
                                                        <Bot className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                                                    </div>
                                                )}
                                                <div className="flex flex-col max-w-[85%] min-w-0">
                                                    <div className={`px-5 py-4 break-words overflow-hidden ${message.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
                                                        {message.role === 'assistant' ? (
                                                            <MessageRenderer content={translatedContent[idx] || message.content} />
                                                        ) : (
                                                            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{translatedContent[idx] || message.content}</p>
                                                        )}
                                                    </div>
                                                    <span className={`text-[10px] text-slate-400 mt-1 ${message.role === 'user' ? 'text-right' : 'text-left'}`}>
                                                        {formatRelativeTime(message.timestamp, () => language)}
                                                    </span>
                                                </div>
                                                {/* TTS Button (tap active bubble again to pause/resume) */}
                                                <button
                                                    onClick={() => playTextToSpeech(translatedContent[idx] || message.content, idx, setError)}
                                                    className={`p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors self-start ${playingMessageIndex === idx
                                                        ? 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10'
                                                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                                                        }`}
                                                    title={playingMessageIndex === idx ? (ttsPaused ? 'Resume reading' : 'Pause reading') : 'Read aloud'}
                                                    aria-label={playingMessageIndex === idx ? (ttsPaused ? 'Resume reading message' : 'Pause reading message') : 'Read message aloud'}
                                                >
                                                    {playingMessageIndex === idx && !ttsPaused ? (
                                                        <Pause className="w-4 h-4 animate-pulse" />
                                                    ) : (
                                                        <Volume2 className={`w-4 h-4 ${playingMessageIndex === idx ? 'animate-pulse' : ''}`} />
                                                    )}
                                                </button>

                                                {message.role === 'user' && (
                                                    <div className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center flex-shrink-0">
                                                        <User className="w-5 h-5 text-white" />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                {isTranslating && (
                                    <p className="text-xs text-slate-400 text-center" role="status">Translating…</p>
                                )}

                                {isTyping && (
                                    <div className="flex gap-4 justify-start">
                                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 border border-teal-100 dark:border-white/10 flex items-center justify-center flex-shrink-0">
                                            <Bot className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                                        </div>
                                        <div className="chat-bubble-ai">
                                            <div className="typing-indicator">
                                                <div className="typing-dot"></div>
                                                <div className="typing-dot"></div>
                                                <div className="typing-dot"></div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                <div ref={messagesEndRef} />
                            </>
                        )}
                    </div>

                    {/* Composer — thin/light per DECISIONS.md: flat paper surface,
                        hairline border, no glass, no glow, motion <= 200ms. */}
                    <div className="p-4 sm:p-6 bg-white dark:bg-[var(--md-sys-color-night-900)] border-t border-slate-200 dark:border-white/10">
                        <div className="max-w-3xl mx-auto flex gap-3 relative">
                            {/* Mic Button — flat, hairline; recording state is a
                                solid surface, not a pulsing glow. */}
                            <button
                                type="button"
                                onClick={isRecording ? stopRecording : startRecording}
                                className={`p-3 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--md-sys-shape-md)] transition-colors duration-[var(--md-sys-motion-duration-short)] ${isRecording
                                    ? 'bg-[var(--md-sys-color-error)] text-white'
                                    : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/10'
                                    }`}
                                title={isRecording ? "Stop Recording" : "Start Recording"}
                                aria-label={isRecording ? "Stop Recording" : "Start Recording"}
                            >
                                {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                            </button>

                            <form onSubmit={handleSubmit} className="flex-1 flex gap-3">
                                <input
                                    type="text"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    placeholder={isRecording ? "Listening..." : t('chat.input.placeholder')}
                                    className="flex-1 composer-input min-h-[44px]"
                                    disabled={isTyping || isRecording}
                                    aria-label={t('chat.input.placeholder')}
                                />
                                {isTyping ? (
                                    <button
                                        type="button"
                                        onClick={stopSending}
                                        className="composer-btn composer-btn--stop flex items-center gap-2 min-h-[44px]"
                                        aria-label="Stop generating"
                                    >
                                        <StopCircle className="w-4 h-4" />
                                        <span>Stop</span>
                                    </button>
                                ) : (
                                    <button
                                        type="submit"
                                        disabled={!input.trim() || isTyping}
                                        className="composer-btn flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
                                    >
                                        <span>{t('chat.send')}</span>
                                        <Send className="w-4 h-4" />
                                    </button>
                                )}
                            </form>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
