'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { databases } from '@/lib/appwrite';
import { ID, Query } from 'appwrite';
import Sidebar from '@/components/Sidebar';
import { Send, Bot, User, Sparkles, Plus, Trash2, MessageSquare, AlertCircle, Mic, Square, Volume2, Globe, ChevronDown, Check } from 'lucide-react';
import MessageRenderer from '@/components/MessageRenderer';

const AI_CHAT_DB_ID = '693718fa0035792b67ac';
const AI_CHAT_COLLECTION_ID = 'ai_chats';

const INDIAN_LANGUAGES = [
    { code: 'en-IN', name: 'English', native: 'English' },
    { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी' },
    { code: 'mr-IN', name: 'Marathi', native: 'मराठी' },
    { code: 'gu-IN', name: 'Gujarati', native: 'ગુજરાતી' },
    { code: 'ta-IN', name: 'Tamil', native: 'தமிழ்' },
    { code: 'te-IN', name: 'Telugu', native: 'తెలుగు' },
    { code: 'bn-IN', name: 'Bengali', native: 'বাংলা' },
    { code: 'kn-IN', name: 'Kannada', native: 'ಕನ್ನಡ' },
    { code: 'ml-IN', name: 'Malayalam', native: 'മലയാളം' },
];

interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
}

interface ChatSession {
    $id: string;
    title: string;
    messages: Message[];
    userId: string;
    createdAt: string;
}

export default function ChatPage() {
    const { user, loading } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [input, setInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Audio & Translation State
    const [chatLanguage, setChatLanguage] = useState('en-IN');
    const [isRecording, setIsRecording] = useState(false);
    const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const [translatedContent, setTranslatedContent] = useState<Record<number, string>>({});
    const [isTranslating, setIsTranslating] = useState(false);

    // Load sessions from Appwrite on mount
    useEffect(() => {
        if (!user) return;

        const fetchSessions = async () => {
            try {
                const response = await databases.listDocuments(
                    AI_CHAT_DB_ID,
                    AI_CHAT_COLLECTION_ID,
                    [Query.equal('userId', user.uid), Query.orderDesc('createdAt')]
                );

                const loadedSessions = response.documents.map(doc => ({
                    $id: doc.$id,
                    title: doc.title,
                    messages: JSON.parse(doc.messages),
                    userId: doc.userId,
                    createdAt: doc.createdAt
                }));

                setSessions(loadedSessions);

                if (loadedSessions.length > 0) {
                    setCurrentSessionId(loadedSessions[0].$id);
                } else {
                    createNewSession();
                }
            } catch (err: any) {
                console.error("Failed to load sessions from DB", err);
                if (err.code === 400 && err.message?.includes('Index not found')) {
                    setError("Database Error: Missing Index. Please create indexes for 'userId' and 'createdAt' in Appwrite Console for 'ai_chats'.");
                }
                if (sessions.length === 0) createNewSession();
            }
        };
        fetchSessions();
    }, [user]);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [sessions, currentSessionId, translatedContent]);

    // Cleanup audio URL on unmount if needed (not strictly used here but good practice)
    useEffect(() => {
        return () => {
            if (mediaRecorderRef.current && isRecording) {
                stopRecording();
            }
        };
    }, [isRecording]);

    // Translate messages when language changes or session changes
    useEffect(() => {
        if (!currentSessionId || chatLanguage === 'en-IN') {
            setTranslatedContent({}); // Reset if English
            return;
        }

        const currentSession = sessions.find(s => s.$id === currentSessionId);
        if (currentSession && currentSession.messages.length > 0) {
            translateAllMessages(currentSession.messages);
        }
    }, [currentSessionId, chatLanguage]);

    const translateAllMessages = async (messages: Message[]) => {
        setIsTranslating(true);
        const textsToTranslate = messages.map(m => m.content);

        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';
            const response = await fetch(`${apiUrl}/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: textsToTranslate, target_lang: chatLanguage.split('-')[0] })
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

        const sessionId = ID.unique();
        const newSession: ChatSession = {
            $id: sessionId,
            title: t('chat.new_chat'),
            messages: [],
            userId: user.uid,
            createdAt: new Date().toISOString(),
        };

        setSessions(prev => [newSession, ...prev]);
        setCurrentSessionId(sessionId);
        setTranslatedContent({});

        try {
            await databases.createDocument(
                AI_CHAT_DB_ID,
                AI_CHAT_COLLECTION_ID,
                sessionId,
                {
                    title: newSession.title,
                    messages: JSON.stringify(newSession.messages),
                    userId: newSession.userId,
                    createdAt: newSession.createdAt
                }
            );
        } catch (error: any) {
            console.error("Failed to create session in DB", error);
            setError(`Failed to create chat session: ${error.message || 'Unknown DB error'}`);
        }
    };

    const deleteSession = async (e: React.MouseEvent, sessionId: string) => {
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
            await databases.deleteDocument(AI_CHAT_DB_ID, AI_CHAT_COLLECTION_ID, sessionId);
        } catch (error: any) {
            console.error("Failed to delete session from DB", error);
            setError(`Failed to delete session: ${error.message || 'Unknown DB error'}`);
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

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';

        try {
            const response = await fetch(`${apiUrl}/speech/stt`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) throw new Error('Speech to text failed');

            const data = await response.json();
            if (data.text) {
                setInput(data.text);
            }
        } catch (err: any) {
            console.error('STT Error:', err);
            setError('Failed to transcribe audio.');
        }
    };

    const playTextToSpeech = async (text: string, index: number) => {
        if (playingMessageIndex === index) {
            // Stop logic could be implemented if we stored the audio instance
            // For now, simple toggle isn't fully robust without ref, but let's just allow playing
            return;
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';
        try {
            setPlayingMessageIndex(index);
            const response = await fetch(`${apiUrl}/speech/tts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, language: chatLanguage }),
            });

            if (!response.ok) throw new Error('Text to speech failed');

            const audioBlob = await response.blob();
            const audioUrl = URL.createObjectURL(audioBlob);
            const audio = new Audio(audioUrl);

            audio.onended = () => setPlayingMessageIndex(null);
            audio.play();
        } catch (err) {
            console.error('TTS Error:', err);
            setPlayingMessageIndex(null);
            setError('Failed to generate speech.');
        }
    };


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !user || !currentSessionId) return;

        const userMessageContent = input.trim();
        setInput('');
        setIsTyping(true);
        setError(null);

        // Get current session snapshot
        const currentSession = sessions.find(s => s.$id === currentSessionId);
        if (!currentSession) return;

        // 1. Add User Message Locally
        const userMessage: Message = { role: 'user', content: userMessageContent, timestamp: Date.now() };
        let currentMessages = [...currentSession.messages, userMessage];

        // Optimistic UI Update
        setSessions(prev => prev.map(s =>
            s.$id === currentSessionId ? { ...s, messages: currentMessages } : s
        ));

        // Update Title if it's the first message
        const isNewChat = currentMessages.length <= 1;
        const newTitle = isNewChat
            ? userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '')
            : currentSession.title;

        // Sync to DB (User Message)
        try {
            await databases.updateDocument(
                AI_CHAT_DB_ID,
                AI_CHAT_COLLECTION_ID,
                currentSessionId,
                {
                    messages: JSON.stringify(currentMessages),
                    title: isNewChat ? newTitle : undefined
                }
            );
        } catch (error: any) {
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
            setSessions(prev => prev.map(s =>
                s.$id === currentSessionId ? { ...s, messages: currentMessages } : s
            ));

            // Sync to DB (AI Message)
            await databases.updateDocument(
                AI_CHAT_DB_ID,
                AI_CHAT_COLLECTION_ID,
                currentSessionId,
                { messages: JSON.stringify(currentMessages) }
            );

            // Translate AI Response if needed
            if (chatLanguage !== 'en-IN') {
                translateMessage(aiResponseContent, currentMessages.length - 1);
            }

        } catch (error: any) {
            console.error('AI Error:', error);
            const errorMessageContent = `Error: ${error.message || 'Could not connect to AI'}`;
            const errorMessage: Message = { role: 'assistant', content: errorMessageContent, timestamp: Date.now() };

            setSessions(prev => prev.map(s =>
                s.$id === currentSessionId ? { ...s, messages: [...s.messages, errorMessage] } : s
            ));
            setError(errorMessageContent);
        } finally {
            setIsTyping(false);
        }
    };

    // Helper to translate single message and update state
    const translateMessage = async (text: string, index: number) => {
        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001/api';
            const response = await fetch(`${apiUrl}/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: [text], target_lang: chatLanguage.split('-')[0] })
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

    if (loading) return null;

    const currentSession = sessions.find(s => s.$id === currentSessionId);

    // Language Dropdown
    const LanguageSelector = () => (
        <div className="relative group">
            <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-sm transition-colors border border-slate-200 dark:border-white/10">
                <Globe className="w-3.5 h-3.5" />
                <span>{INDIAN_LANGUAGES.find(l => l.code === chatLanguage)?.name || 'English'}</span>
                <ChevronDown className="w-3 h-3 opacity-50" />
            </button>
            <div className="absolute right-0 top-full mt-2 w-48 py-1 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 shadow-xl backdrop-blur-xl z-50 hidden group-hover:block">
                {INDIAN_LANGUAGES.map(lang => (
                    <button
                        key={lang.code}
                        onClick={() => setChatLanguage(lang.code)}
                        className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between hover:bg-slate-50 dark:hover:bg-white/5 transition-colors
                            ${chatLanguage === lang.code ? 'text-teal-600 dark:text-teal-400' : 'text-slate-600 dark:text-slate-300'}
                        `}
                    >
                        <span>{lang.name}</span>
                        {chatLanguage === lang.code && <Check className="w-3 h-3" />}
                    </button>
                ))}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] flex transition-colors duration-500">
            <Sidebar />

            <main className="lg:pl-64 flex-1 flex h-screen bg-grid-pattern">
                {/* Left: Chat Sessions List */}
                <div className="w-72 border-r border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-[#111827]/50 backdrop-blur-xl hidden xl:flex flex-col">
                    <div className="p-4 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                        <h2 className="font-bold text-slate-800 dark:text-white tracking-tight">{t('chat.sidebar_title')}</h2>
                        <button
                            onClick={createNewSession}
                            className="p-2 bg-gradient-to-r from-teal-500 to-electric-blue text-white rounded-lg hover:opacity-90 transition-colors shadow-lg shadow-teal-500/20"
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
                                    onClick={(e) => deleteSession(e, session.$id)}
                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 transition-all"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right: Active Chat */}
                <div className="flex-1 flex flex-col">
                    {/* Header */}
                    <header className="px-6 py-4 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 flex items-center justify-between sticky top-0 z-10">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center shadow-lg shadow-teal-500/20">
                                <Bot className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h1 className="font-semibold text-slate-900 dark:text-white">{currentSession?.title || t('chat.header.title')}</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{t('chat.header.subtitle')}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <LanguageSelector />
                        </div>
                    </header>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {error && (
                            <div className="flex justify-center mb-4 px-6">
                                <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-lg text-sm flex items-center gap-2 backdrop-blur-sm">
                                    <AlertCircle className="w-4 h-4" />
                                    {error}
                                </div>
                            </div>
                        )}

                        {(!currentSession || currentSession.messages.length === 0) ? (
                            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center mb-6 shadow-lg shadow-teal-500/25 animate-float">
                                    <Sparkles className="w-10 h-10 text-white" />
                                </div>
                                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{t('chat.welcome.title')}</h2>
                                <p className="text-slate-500 dark:text-slate-400 mb-8">{t('chat.welcome.subtitle')}</p>

                                <div className="flex flex-wrap justify-center gap-3">
                                    {promptSuggestions.map((prompt, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => setInput(prompt)}
                                            className="px-4 py-2.5 glass-card text-sm text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 hover:border-teal-500/30 transition-all duration-300"
                                        >
                                            {prompt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                {currentSession.messages.map((message, idx) => (
                                    <div
                                        key={idx}
                                        className={`flex gap-4 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                    >
                                        {message.role === 'assistant' && (
                                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 border border-teal-100 dark:border-white/10 flex items-center justify-center flex-shrink-0">
                                                <Bot className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                                            </div>
                                        )}
                                        <div className={`max-w-xl px-5 py-4 break-words overflow-hidden ${message.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
                                            {message.role === 'assistant' ? (
                                                <MessageRenderer content={translatedContent[idx] || message.content} />
                                            ) : (
                                                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{translatedContent[idx] || message.content}</p>
                                            )}
                                        </div>
                                        {/* TTS Button */}
                                        <button
                                            onClick={() => playTextToSpeech(translatedContent[idx] || message.content, idx)}
                                            className={`p-2 rounded-full transition-colors ${playingMessageIndex === idx
                                                ? 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10'
                                                : 'text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                                                }`}
                                            title="Read aloud"
                                        >
                                            <Volume2 className={`w-4 h-4 ${playingMessageIndex === idx ? 'animate-pulse' : ''}`} />
                                        </button>

                                        {message.role === 'user' && (
                                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center flex-shrink-0">
                                                <User className="w-5 h-5 text-white" />
                                            </div>
                                        )}
                                    </div>
                                ))}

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

                    {/* Input Area */}
                    <div className="p-6 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-t border-slate-200 dark:border-white/5">
                        <div className="max-w-3xl mx-auto flex gap-3 relative">
                            {/* Mic Button */}
                            <button
                                type="button"
                                onClick={isRecording ? stopRecording : startRecording}
                                className={`p-3 rounded-xl transition-all duration-300 ${isRecording
                                    ? 'bg-red-500 shadow-lg shadow-red-500/30 animate-pulse text-white'
                                    : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/10'
                                    }`}
                                title={isRecording ? "Stop Recording" : "Start Recording"}
                            >
                                {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                            </button>

                            <form onSubmit={handleSubmit} className="flex-1 flex gap-3">
                                <input
                                    type="text"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    placeholder={isRecording ? "Listening..." : t('chat.input.placeholder')}
                                    className="flex-1 input-glass"
                                    disabled={isTyping || isRecording}
                                />
                                <button
                                    type="submit"
                                    disabled={!input.trim() || isTyping}
                                    className="btn-gradient ripple flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <span>{t('chat.send')}</span>
                                    <Send className="w-4 h-4" />
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
