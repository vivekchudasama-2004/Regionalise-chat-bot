'use client';

import './page.css';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import Sidebar from '@/components/layout/Sidebar';
import {
    MessageSquare, Send, Plus, MoreVertical, Search,
    Mic, Bot, User as UserIcon, Trash2, Sparkles, Square, Volume2, AlertCircle, Loader2, Check, ChevronDown, FileText
} from 'lucide-react';
import { AnalyticsService } from '@/lib/analytics/service';
import MessageRenderer from '@/components/chat/MessageRenderer';
import {
    listSessions, createSession, deleteSession as storeDeleteSession,
    loadMessages, appendMessage, updateSessionTitle,
    type SessionMeta,
} from '@/lib/chat/store';

interface SourceRef {
    label: string;
    file: string | null;
    page: number | null;
}

interface Message {
    role: 'user' | 'assistant';
    content: string;
    originalContent?: string; // For restoring after translation
    sources?: SourceRef[]; // Document citations returned by the RAG API
    timestamp: number;
}

export default function RegionalChatPage() {
    const { user, loading: authLoading } = useAuth();
    const { t } = useLanguage();
    const [sessions, setSessions] = useState<SessionMeta[]>([]);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [messagesLoading, setMessagesLoading] = useState(false);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [language, setLanguage] = useState('en-in');
    const [isRecording, setIsRecording] = useState(false);
    const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sessionSearch, setSessionSearch] = useState('');

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const router = useRouter();

    // Load sessions from Appwrite
    useEffect(() => {
        if (!user) return;

        let cancelled = false;

        const fetchSessions = async () => {
            try {
                const loadedSessions = await listSessions('regional', user.uid);
                if (cancelled) return;

                setSessions(loadedSessions);

                if (loadedSessions.length > 0) {
                    setCurrentSessionId(loadedSessions[0].$id);
                } else {
                    createNewSession();
                }
            } catch (err: any) {
                console.error("Failed to load sessions from DB", err);
                if (cancelled) return;
                if (err.code === 400 && err.message?.includes('Index not found')) {
                    setError("Database Error: Missing Index. Please create indexes for 'userId' and 'createdAt' in Appwrite Console.");
                } else {
                    // Mock session if DB fails (e.g. not set up)
                    // Don't overwrite error if it's a specific DB issue we want to show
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

        loadMessages('regional', currentSessionId)
            .then(loaded => {
                if (!cancelled) setMessages(loaded);
            })
            .catch(err => {
                console.error("Failed to load messages", err);
                if (!cancelled) setMessages([]);
            })
            .finally(() => {
                if (!cancelled) setMessagesLoading(false);
            });

        return () => { cancelled = true; };
    }, [user, currentSessionId]);

    // Auth redirect (in an effect â€” never during render)
    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    // Translation Logic
    const translateChatSession = async (targetLang: string) => {
        if (!currentSessionId) return;

        if (messagesLoading || messages.length === 0) return;

        if (targetLang === 'en-in') {
            const restoredMessages = messages.map(msg => ({
                ...msg,
                content: msg.originalContent || msg.content
            }));
            setMessages(restoredMessages);
            return;
        }

        const messagesToTranslate = messages.map(msg => msg.originalContent || msg.content);
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';

        try {
            const response = await fetch(`${apiUrl}/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: messagesToTranslate, target_lang: targetLang.split('-')[0] })
            });

            if (!response.ok) throw new Error('Translation failed');

            const data = await response.json();
            const translatedTexts = data.translated_texts;

            const updatedMessages = messages.map((msg, idx) => ({
                ...msg,
                originalContent: msg.originalContent || msg.content,
                content: translatedTexts[idx] || msg.content
            }));

            setMessages(updatedMessages);

        } catch (err) {
            console.error("Translation error", err);
            setError("Failed to translate chat");
        }
    };

    useEffect(() => {
        if (currentSessionId && language) {
            translateChatSession(language);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [language, currentSessionId, messagesLoading]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sessions, currentSessionId]);

    const getAppwriteLanguage = (code: string) => {
        // Appwrite Enum only supports specific values. Map our codes to them.
        // Current allowed: (English, Spanish, French, German, Chinese)
        const map: Record<string, string> = {
            'en': 'English',
            'es': 'Spanish',
            'fr': 'French',
            'de': 'German',
            'zh': 'Chinese'
        };
        const mainCode = code.split('-')[0];
        return map[mainCode] || 'English'; // Fallback to English to prevent crash
    };

    const createNewSession = async () => {
        if (!user) return;

        try {
            const sessionId = await createSession('regional', {
                userId: user.uid,
                title: t('regional.new_chat'),
                language: getAppwriteLanguage(language || 'en-IN'),
            });

            setSessions(prev => [{
                $id: sessionId,
                title: t('regional.new_chat'),
                userId: user.uid,
                createdAt: new Date().toISOString(),
            }, ...prev]);
            setCurrentSessionId(sessionId);
            setMessages([]);

            // Seed the welcome assistant message as the session's first document
            const welcomeMessage: Message = {
                role: 'assistant',
                content: t('regional.welcome.subtitle'),
                timestamp: Date.now(),
            };
            setMessages([welcomeMessage]);
            appendMessage('regional', sessionId, user.uid, welcomeMessage).catch(err =>
                console.error("Failed to save welcome message", err)
            );
        } catch (error: any) {
            console.error("Failed to create session in DB", error);
            setError(`Failed to create session in DB: ${error.message || 'Unknown error'}`);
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
            await storeDeleteSession('regional', sessionId);
        } catch (error) {
            console.error("Failed to delete session from DB", error);
        }
    };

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

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                await handleAudioUpload(audioBlob);
                stream.getTracks().forEach(track => track.stop()); // Stop mic
            };

            mediaRecorder.start();
            setIsRecording(true);
            setError(null);
        } catch (err) {
            console.error('Error accessing microphone:', err);
            setError('Could not access microphone. Please check permissions.');
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
    };

    const handleAudioUpload = async (audioBlob: Blob) => {
        setSending(true);
        const formData = new FormData();
        formData.append('file', audioBlob, 'recording.webm');
        formData.append('language', language);
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';

        try {
            const response = await fetch(`${apiUrl}/speech/stt`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) throw new Error('Failed to transcribe audio');

            const data = await response.json();
            if (data.text) {
                setInput(data.text);
            }
        } catch (err: any) {
            setError('Failed to process speech: ' + err.message);
        } finally {
            setSending(false);
        }
    };

    const playTextToSpeech = async (text: string, index: number) => {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';
        try {
            setPlayingMessageIndex(index);
            const response = await fetch(`${apiUrl}/speech/tts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, language }),
            });

            if (!response.ok) throw new Error('Failed to generate speech');

            const audioBlob = await response.blob();
            const audioUrl = URL.createObjectURL(audioBlob);
            const audio = new Audio(audioUrl);

            audio.onended = () => setPlayingMessageIndex(null);
            audio.play();
        } catch (err) {
            console.error('TTS Error:', err);
            setPlayingMessageIndex(null);
        }
    };


    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !user || !currentSessionId) return;

        const userMessageContent = input.trim();
        const sessionId = currentSessionId;
        setInput('');
        setSending(true);
        setError(null);

        // 1. Add User Message Locally
        const userMessage: Message = { role: 'user', content: userMessageContent, timestamp: Date.now() };
        let currentMessages = [...messages, userMessage];

        // Optimistically update UI
        setMessages(currentMessages);

        // First user message names the chat
        const isFirstUserMessage = messages.filter(m => m.role === 'user').length === 0;
        if (isFirstUserMessage) {
            const newTitle = userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '');
            setSessions(prev => prev.map(s => (s.$id === sessionId ? { ...s, title: newTitle } : s)));
            updateSessionTitle('regional', sessionId, newTitle).catch(err =>
                console.error("Failed to update session title", err)
            );
        }

        // 2. Sync user message as its own document
        try {
            await appendMessage('regional', sessionId, user.uid, userMessage);
        } catch (error: any) {
            console.error("Failed to sync user message to DB", error);
            // Continue anyway to get AI response
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';

        try {
            const response = await fetch(`${apiUrl}/chat/query`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    text: userMessageContent,
                    mode: 'rag',
                    stream: true,
                    history: currentMessages.map(m => ({ role: m.role, content: m.content }))
                }),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Failed to get response: ${response.status} ${errorText}`);
            }

            // Non-JSON response = SSE token stream (text/event-stream)
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream')) {
                const data = await response.json();
                currentMessages = [...currentMessages, {
                    role: 'assistant', content: data.message || '', timestamp: Date.now(),
                    sources: Array.isArray(data.sources) ? data.sources : undefined,
                } as Message];
                setMessages(currentMessages);
                await appendMessage('regional', sessionId, user.uid, currentMessages[currentMessages.length - 1]).catch(() => {});
            } else {
                // 3. Stream tokens into a live assistant bubble
                const aiMessage: Message = { role: 'assistant', content: '', timestamp: Date.now() };
                currentMessages = [...currentMessages, aiMessage];
                const aiIndex = currentMessages.length - 1;
                setMessages(currentMessages);

                const reader = response.body?.getReader();
                const decoder = new TextDecoder();
                let full = '';
                let buffer = '';

                while (reader) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });

                    const frames = buffer.split('\n\n');
                    buffer = frames.pop() || '';

                    for (const frame of frames) {
                        const line = frame.trim();
                        if (!line.startsWith('data:')) continue;
                        const payload = line.slice(5).trim();
                        if (payload === '[DONE]') continue;

                        try {
                            const evt = JSON.parse(payload);
                            if (evt.token) {
                                full += evt.token;
                                // Progressive UI update for the streaming bubble
                                setMessages(prev => prev.map((m, i) =>
                                    i === aiIndex ? { ...m, content: full } : m
                                ));
                            }
                            if (evt.done && Array.isArray(evt.sources)) {
                                // Citations arrive on the final frame
                                setMessages(prev => prev.map((m, i) =>
                                    i === aiIndex ? { ...m, sources: evt.sources } : m
                                ));
                            }
                        } catch {
                            // ignore malformed frame
                        }
                    }
                }

                if (!full) full = 'Sorry, I received an empty response. Please try again.';
                setMessages(prev => prev.map((m, i) =>
                    i === aiIndex ? { ...m, content: full, originalContent: full } : m
                ));

                // 4. Persist the completed answer as its own document
                try {
                    await appendMessage('regional', sessionId, user.uid, {
                        role: 'assistant', content: full, timestamp: Date.now()
                    });
                } catch (error: any) {
                    console.error("Failed to sync AI message to DB", error);
                    setError(`Failed to save AI response: ${error.message || 'Unknown DB error'}`);
                }
            }

        } catch (error: any) {
            console.error('Failed to send message:', error);
            const errorMessageContent = error.message === 'Failed to fetch'
                ? `Error: Could not connect to the backend server at ${apiUrl}. Please ensure the backend is running.`
                : 'Sorry, I encountered an error: ' + (error.message || 'Unknown error');

            const errorMessage: Message = { role: 'assistant', content: errorMessageContent, timestamp: Date.now() };

            // Show error in UI
            setMessages(prev => [...prev, errorMessage]);
            appendMessage('regional', sessionId, user.uid, errorMessage).catch(() => {});
        } finally {
            setSending(false);
        }
    };

    if (authLoading) return null;

    if (authLoading) return null;
    if (!user) return null;

    const currentSession = sessions.find(s => s.$id === currentSessionId);

    // Filter valid languages for dropdown
    const languages = [
        { code: 'en-IN', name: 'English', flag: 'ðŸ‡¬ðŸ‡§' },
        { code: 'hi-IN', name: 'Hindi', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'ta-IN', name: 'Tamil', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'te-IN', name: 'Telugu', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'bn-IN', name: 'Bengali', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'kn-IN', name: 'Kannada', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'ml-IN', name: 'Malayalam', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'mr-IN', name: 'Marathi', flag: 'ðŸ‡®ðŸ‡³' },
        { code: 'gu-IN', name: 'Gujarati', flag: 'ðŸ‡®ðŸ‡³' },
    ];

    return (
        <div className="flex h-screen bg-slate-50 dark:bg-[#080c14] font-sans text-foreground selection:bg-teal-500/30 transition-colors duration-500">
            <Sidebar />
            <main className="lg:pl-64 w-full flex h-full relative overflow-hidden bg-grid-pattern">
                {/* Visual effect removed based on user feedback */}

                {/* Left: Recent Chats List */}
                <div className="w-80 border-r border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-[#0f172a]/50 backdrop-blur-xl hidden xl:flex flex-col">
                    <div className="p-4 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                        <h2 className="font-bold text-slate-800 dark:text-white tracking-tight">{t('regional.sidebar_title')}</h2>
                        <button onClick={createNewSession} className="p-2 bg-gradient-to-r from-teal-500 to-electric-blue text-white rounded-lg hover:opacity-90 transition-colors shadow-lg shadow-teal-500/20">
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="p-3">
                        <div className="relative group">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 dark:text-slate-500 group-focus-within:text-teal-500 dark:group-focus-within:text-teal-400 transition-colors" />
                            <input
                                type="text"
                                value={sessionSearch}
                                onChange={(e) => setSessionSearch(e.target.value)}
                                placeholder={t('regional.search_placeholder')}
                                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-teal-500/50 transition-all"
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
                        {sessions
                            .filter(s =>
                                !sessionSearch.trim() ||
                                s.title.toLowerCase().includes(sessionSearch.trim().toLowerCase()) ||
                                (s.lastMessagePreview || '').toLowerCase().includes(sessionSearch.trim().toLowerCase())
                            )
                            .map(session => (
                            <div
                                key={session.$id}
                                onClick={() => setCurrentSessionId(session.$id)}
                                className={`
                                    group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border border-transparent
                                    ${currentSessionId === session.$id
                                        ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm border-slate-200 dark:border-white/5'
                                        : 'hover:bg-white/60 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}
                                `}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <MessageSquare className={`w-4 h-4 flex-shrink-0 ${currentSessionId === session.$id ? 'text-teal-500 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`} />
                                    <div className="flex flex-col min-w-0">
                                        <span className="truncate text-sm font-medium">{session.title}</span>
                                        <span className="text-[10px] opacity-60 truncate">
                                            {session.lastMessagePreview || t('regional.new_chat')}
                                        </span>
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => deleteSessionLocal(e, session.$id)}
                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition-all"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right: Active Chat */}
                <div className="flex-1 flex flex-col bg-transparent relative">
                    {/* Chat Header */}
                    <header className="border-b border-slate-200 dark:border-white/5 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl px-6 py-4 flex items-center justify-between sticky top-0 z-10">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-gradient-to-tr from-teal-500 to-electric-blue rounded-xl flex items-center justify-center text-white shadow-lg shadow-teal-500/20 border border-white/10">
                                <Bot className="w-5 h-5" />
                            </div>
                            <div>
                                <h1 className="font-bold text-slate-900 dark:text-white tracking-tight">{currentSession?.title || t('regional.header.title')}</h1>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </span>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('regional.header.subtitle')}</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="relative group">
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className="appearance-none pl-4 pr-10 py-2 rounded-xl bg-slate-100 dark:bg-white/5 text-sm text-slate-700 dark:text-slate-200 focus:ring-1 focus:ring-teal-500/50 outline-none hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer border border-slate-200 dark:border-white/10"
                                >
                                    {languages.map(lang => (
                                        <option key={lang.code} value={lang.code} className="bg-white dark:bg-neutral-900 text-slate-900 dark:text-white">
                                            {lang.flag} {lang.name}
                                        </option>
                                    ))}
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                    <ChevronDown className="w-3.5 h-3.5" />
                                </div>
                            </div>
                        </div>
                    </header>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
                        {messagesLoading ? (
                            <div className="flex justify-center py-10">
                                <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
                            </div>
                        ) : messages.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center p-8 min-h-full">
                                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center mb-6 shadow-lg shadow-teal-500/25 animate-float">
                                    <Sparkles className="w-8 h-8 text-white" />
                                </div>
                                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white mb-3 tracking-tight">{t('regional.welcome.title')}</h2>
                                <p className="text-slate-500 dark:text-slate-400 max-w-md mb-8 leading-relaxed text-center">
                                    {t('regional.welcome.subtitle')}
                                </p>
                            </div>
                        ) : (
                            messages.map((msg, index) => (
                                <div
                                    key={index}
                                    className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    {msg.role === 'assistant' && (
                                        <div className="w-8 h-8 bg-gradient-to-tr from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white flex-shrink-0 mt-1 shadow-lg border border-white/10">
                                            <Bot className="w-4 h-4" />
                                        </div>
                                    )}
                                    <div className="flex flex-col max-w-[85%] lg:max-w-[70%]">
                                        <div
                                            className={`
                                                relative group rounded-2xl px-5 py-3.5 shadow-md break-words overflow-hidden
                                                ${msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}
                                            `}
                                        >
                                            {msg.role === 'assistant' ? (
                                                <MessageRenderer content={msg.content} />
                                            ) : (
                                                <p className="whitespace-pre-wrap leading-relaxed text-[15px]">{msg.content}</p>
                                            )}

                                            {/* TTS Button */}
                                            {msg.role === 'assistant' && (
                                                <button
                                                    onClick={() => playTextToSpeech(msg.content, index)}
                                                    className={`absolute -right-10 top-2 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors ${playingMessageIndex === index ? 'text-teal-500 animate-pulse' : 'text-slate-400 hover:text-teal-500'
                                                        }`}
                                                    title="Read aloud"
                                                >
                                                    <Volume2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>

                                        {/* Document citations */}
                                        {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 px-1">
                                                <FileText className="w-3 h-3 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                                                {msg.sources.map((src, srcIdx) => (
                                                    <span
                                                        key={srcIdx}
                                                        className="text-[10px] font-mono bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-slate-500 dark:text-slate-400"
                                                        title={`Source: ${src.file || 'knowledge base'}${src.page ? `, page ${src.page}` : ''}`}
                                                    >
                                                        {src.label}{src.file ? ` · ${src.file}` : ''}{src.page ? ` p.${src.page}` : ''}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        <span className="text-[10px] text-slate-400 mt-1.5 px-1 self-end font-mono">
                                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                    {msg.role === 'user' && (
                                        <div className="w-8 h-8 bg-slate-100 dark:bg-neutral-800 rounded-lg flex items-center justify-center text-slate-400 flex-shrink-0 mt-1 overflow-hidden border border-slate-200 dark:border-white/10">
                                            {user.photoURL ? (
                                                <img src={user.photoURL} alt="User" className="w-full h-full object-cover" />
                                            ) : (
                                                <UserIcon className="w-4 h-4" />
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                        {sending && (
                            <div className="flex gap-4">
                                <div className="w-8 h-8 bg-gradient-to-tr from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white flex-shrink-0 border border-white/10">
                                    <Bot className="w-4 h-4" />
                                </div>
                                <div className="chat-bubble-ai">
                                    <div className="flex space-x-1.5">
                                        <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce"></div>
                                        <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce typing-dot-2"></div>
                                        <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce typing-dot-3"></div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex justify-center">
                                <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-lg text-sm flex items-center gap-2 backdrop-blur-sm">
                                    <AlertCircle className="w-4 h-4" />
                                    {error}
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Area */}
                    <div className="p-4 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-t border-slate-200 dark:border-white/5">
                        <div className="max-w-3xl mx-auto">
                            <form onSubmit={handleSend} className="glass-card p-2.5 flex items-center">
                                <div className="flex-1 flex items-center">
                                    <input
                                        type="text"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        placeholder={isRecording ? t('regional.input.listening') : t('regional.input.placeholder')}
                                        className="flex-1 bg-transparent border-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-0 text-sm py-3 px-3"
                                        disabled={sending}
                                    />
                                    <button
                                        type="button"
                                        onClick={isRecording ? stopRecording : startRecording}
                                        className={`p-2 rounded-full transition-all ${isRecording
                                            ? 'text-red-500 bg-red-500/10 hover:bg-red-500/20 animate-pulse'
                                            : 'text-slate-400 hover:text-teal-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-white/5'
                                            }`}
                                        title={isRecording ? "Stop recording" : "Start recording"}
                                    >
                                        {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                                    </button>
                                </div>
                                <button
                                    type="submit"
                                    disabled={!input.trim() || sending}
                                    className={`p-2.5 ml-2 rounded-xl transition-all duration-200 ${input.trim()
                                        ? 'btn-gradient-primary text-white shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30'
                                        : 'bg-slate-100 dark:bg-white/5 text-slate-400 cursor-not-allowed'
                                        }`}
                                >
                                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                                </button>
                            </form>
                            <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-3 font-medium">
                                {t('regional.disclaimer')}
                            </p>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
