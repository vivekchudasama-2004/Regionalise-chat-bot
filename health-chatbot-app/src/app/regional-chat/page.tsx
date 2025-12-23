'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from '@/components/Sidebar';
import {
    MessageSquare, Send, Plus, MoreVertical, Search,
    Mic, Bot, User as UserIcon, Trash2, Sparkles, Square, Volume2, AlertCircle, Loader2
} from 'lucide-react';
import { AnalyticsService } from '@/lib/analytics';
import { databases } from '@/lib/appwrite';
import { ID, Query } from 'appwrite';

const REGIONAL_DB_ID = '693718fa0035792b67ac';
const REGIONAL_COLLECTION_ID = 'regional_chats'; // We need to ensure this exists

interface Message {
    role: 'user' | 'assistant';
    content: string;
    originalContent?: string; // For restoring after translation
    timestamp: number;
    $id?: string;
}

interface ChatSession {
    $id: string; // Appwrite ID
    title: string;
    messages: Message[];
    userId: string;
    createdAt: string;
}

export default function RegionalChatPage() {
    const { user, loading: authLoading } = useAuth();
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [language, setLanguage] = useState('en-in');
    const [isRecording, setIsRecording] = useState(false);
    const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const router = useRouter();

    // Load sessions from Appwrite
    useEffect(() => {
        if (!user) return;

        const fetchSessions = async () => {
            try {
                // Fetch from Appwrite
                const response = await databases.listDocuments(
                    REGIONAL_DB_ID,
                    REGIONAL_COLLECTION_ID,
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

            } catch (err) {
                console.error("Failed to load sessions from DB, using fallback", err);
                // Mock session if DB fails (e.g. not set up)
                if (sessions.length === 0) createNewSession();
            }
        };
        fetchSessions();
    }, [user]);

    // Translation Logic
    const translateChatSession = async (targetLang: string) => {
        if (!currentSessionId) return;

        const session = sessions.find(s => s.$id === currentSessionId);
        if (!session) return;

        if (targetLang === 'en-in') {
            const restoredMessages = session.messages.map(msg => ({
                ...msg,
                content: msg.originalContent || msg.content
            }));

            setSessions(prev => prev.map(s =>
                s.$id === currentSessionId ? { ...s, messages: restoredMessages } : s
            ));
            return;
        }

        const messagesToTranslate = session.messages.map(msg => msg.originalContent || msg.content);

        try {
            const response = await fetch('http://127.0.0.1:8000/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: messagesToTranslate, target_lang: targetLang.split('-')[0] })
            });

            if (!response.ok) throw new Error('Translation failed');

            const data = await response.json();
            const translatedTexts = data.translated_texts;

            const updatedMessages = session.messages.map((msg, idx) => ({
                ...msg,
                originalContent: msg.originalContent || msg.content,
                content: translatedTexts[idx] || msg.content
            }));

            setSessions(prev => prev.map(s =>
                s.$id === currentSessionId ? { ...s, messages: updatedMessages } : s
            ));

        } catch (err) {
            console.error("Translation error", err);
            setError("Failed to translate chat");
        }
    };

    useEffect(() => {
        if (currentSessionId && language) {
            translateChatSession(language);
        }
    }, [language, currentSessionId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [sessions, currentSessionId]);

    const createNewSession = async () => {
        const sessionId = ID.unique();
        const newSession: ChatSession = {
            $id: sessionId,
            title: 'New Regional Chat',
            messages: [{
                role: 'assistant',
                content: 'Hello! I am your Regional Health Assistant. I can answer questions based on the documents you have uploaded. How can I help you today?',
                timestamp: Date.now()
            }],
            userId: user?.uid || '',
            createdAt: new Date().toISOString(),
        };

        setSessions(prev => [newSession, ...prev]);
        setCurrentSessionId(newSession.$id);

        if (user) {
            try {
                await databases.createDocument(
                    REGIONAL_DB_ID,
                    REGIONAL_COLLECTION_ID,
                    sessionId,
                    {
                        title: newSession.title,
                        messages: JSON.stringify(newSession.messages),
                        userId: newSession.userId,
                        createdAt: newSession.createdAt
                    }
                );
            } catch (error) {
                console.error("Failed to create session in DB", error);
            }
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

        if (user) {
            try {
                await databases.deleteDocument(REGIONAL_DB_ID, REGIONAL_COLLECTION_ID, sessionId);
            } catch (error) {
                console.error("Failed to delete session from DB", error);
            }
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

        try {
            const response = await fetch('http://127.0.0.1:8000/api/speech/stt', {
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
        try {
            setPlayingMessageIndex(index);
            const response = await fetch('http://127.0.0.1:8000/api/speech/tts', {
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
        setInput('');
        setSending(true);
        setError(null);

        // Add user message immediately
        const userMessage: Message = { role: 'user', content: userMessageContent, timestamp: Date.now() };

        let updatedMessagesForDB: Message[] = [];

        // Update Local State for User Message
        setSessions(prev => prev.map(session => {
            if (session.$id === currentSessionId) {
                updatedMessagesForDB = [...session.messages, userMessage];
                const title = session.messages.length <= 1 ? userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '') : session.title;
                return {
                    ...session,
                    title,
                    messages: updatedMessagesForDB
                };
            }
            return session;
        }));

        // Sync User Message to DB
        try {
            await databases.updateDocument(
                REGIONAL_DB_ID,
                REGIONAL_COLLECTION_ID,
                currentSessionId,
                {
                    messages: JSON.stringify(updatedMessagesForDB),
                    title: updatedMessagesForDB.length <= 2 ? userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '') : undefined
                }
            );
        } catch (error) {
            console.error("Failed to sync user message to DB", error);
        }

        try {
            const response = await fetch('http://127.0.0.1:8000/api/chat/query', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    text: userMessageContent,
                    mode: 'rag',
                    history: sessions.find(s => s.$id === currentSessionId)?.messages.map(m => ({ role: m.role, content: m.content })) || []
                }),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Failed to get response: ${response.status} ${errorText}`);
            }

            const data = await response.json();
            const aiMessage: Message = { role: 'assistant', content: data.message, timestamp: Date.now() };

            // Update Local State for AI Message
            let finalMessagesForDB: Message[] = [];
            setSessions(prev => prev.map(session => {
                if (session.$id === currentSessionId) {
                    finalMessagesForDB = [...session.messages, aiMessage];
                    return {
                        ...session,
                        messages: finalMessagesForDB
                    };
                }
                return session;
            }));

            // Sync AI Message to DB
            try {
                await databases.updateDocument(
                    REGIONAL_DB_ID,
                    REGIONAL_COLLECTION_ID,
                    currentSessionId,
                    {
                        messages: JSON.stringify(finalMessagesForDB)
                    }
                );
            } catch (error) {
                console.error("Failed to sync AI message to DB", error);
            }

        } catch (error: any) {
            console.error('Failed to send message:', error);
            const errorMessageContent = error.message === 'Failed to fetch'
                ? 'Error: Could not connect to the backend server. Please ensure the backend is running on port 8000.'
                : 'Sorry, I encountered an error: ' + (error.message || 'Unknown error');

            const errorMessage: Message = { role: 'assistant', content: errorMessageContent, timestamp: Date.now() };
            setSessions(prev => prev.map(session => {
                if (session.$id === currentSessionId) {
                    return {
                        ...session,
                        messages: [...session.messages, errorMessage]
                    };
                }
                return session;
            }));
        } finally {
            setSending(false);
        }
    };

    if (authLoading) return null;
    if (!user) {
        router.push('/login');
        return null;
    }

    const currentSession = sessions.find(s => s.$id === currentSessionId);

    return (
        <div className="flex h-screen bg-white dark:bg-black font-sans text-foreground selection:bg-indigo-500/30">
            <Sidebar />
            <main className="lg:pl-64 w-full flex h-full relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-black/[0.02] dark:bg-grid-white/[0.02] -z-10" />
                <div className="absolute top-0 right-0 p-20 bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />

                {/* Left: Recent Chats List */}
                <div className="w-80 border-r border-neutral-200 dark:border-white/5 bg-white/80 dark:bg-black/20 backdrop-blur-xl hidden xl:flex flex-col">
                    <div className="p-4 border-b border-neutral-200 dark:border-white/5 flex items-center justify-between">
                        <h2 className="font-bold text-neutral-900 dark:text-white tracking-tight">Regional Chats</h2>
                        <button onClick={createNewSession} className="p-2 bg-neutral-100 dark:bg-white/5 text-neutral-900 dark:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-white/10 transition-colors border border-neutral-200 dark:border-white/5">
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="p-3">
                        <div className="relative group">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-neutral-500 group-focus-within:text-white transition-colors" />
                            <input
                                type="text"
                                placeholder="Search chats..."
                                className="w-full pl-9 pr-4 py-2 bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/5 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all"
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
                        {sessions.map(session => (
                            <div
                                key={session.$id}
                                onClick={() => setCurrentSessionId(session.$id)}
                                className={`
                                    group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border border-transparent
                                    ${currentSessionId === session.$id
                                        ? 'bg-neutral-100 dark:bg-white/10 text-neutral-900 dark:text-white shadow-sm'
                                        : 'hover:bg-neutral-50 dark:hover:bg-white/5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'}
                                `}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <MessageSquare className={`w-4 h-4 flex-shrink-0 ${currentSessionId === session.$id ? 'text-indigo-400' : 'text-neutral-600'}`} />
                                    <div className="flex flex-col min-w-0">
                                        <span className="truncate text-sm font-medium">{session.title}</span>
                                        <span className="text-[10px] opacity-60 truncate">
                                            {session.messages.length > 0 ? session.messages[session.messages.length - 1].content : 'New Chat'}
                                        </span>
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => deleteSession(e, session.$id)}
                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-neutral-500 hover:text-red-400 rounded-lg transition-all"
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
                    <header className="border-b border-neutral-200 dark:border-white/5 bg-white/50 dark:bg-black/40 backdrop-blur-xl px-6 py-4 flex items-center justify-between sticky top-0 z-10">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 border border-white/10">
                                <Bot className="w-5 h-5" />
                            </div>
                            <div>
                                <h1 className="font-bold text-neutral-900 dark:text-white tracking-tight">{currentSession?.title || 'New Regional Chat'}</h1>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </span>
                                    <p className="text-xs text-neutral-400">Regional Assistant • Online</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className="appearance-none pl-4 pr-10 py-2 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 text-sm text-neutral-900 dark:text-white focus:ring-1 focus:ring-indigo-500/50 outline-none hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    <option value="en-IN" className="bg-neutral-900 text-white">🇬🇧 English (India)</option>
                                    <option value="hi-IN" className="bg-neutral-900 text-white">🇮🇳 Hindi</option>
                                    <option value="ta-IN" className="bg-neutral-900 text-white">🇮🇳 Tamil</option>
                                    <option value="te-IN" className="bg-neutral-900 text-white">🇮🇳 Telugu</option>
                                    <option value="bn-IN" className="bg-neutral-900 text-white">🇮🇳 Bengali</option>
                                    <option value="kn-IN" className="bg-neutral-900 text-white">🇮🇳 Kannada</option>
                                    <option value="ml-IN" className="bg-neutral-900 text-white">🇮🇳 Malayalam</option>
                                    <option value="mr-IN" className="bg-neutral-900 text-white">🇮🇳 Marathi</option>
                                    <option value="gu-IN" className="bg-neutral-900 text-white">🇮🇳 Gujarati</option>
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
                                    <Sparkles className="w-3.5 h-3.5" />
                                </div>
                            </div>
                        </div>
                    </header>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
                        {currentSession?.messages.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center p-8 min-h-full">
                                <div className="w-12 h-12 rounded-full bg-white dark:bg-white/10 flex items-center justify-center mb-6 shadow-sm border border-neutral-200 dark:border-white/5">
                                    <Sparkles className="w-6 h-6 text-indigo-500 dark:text-indigo-400" />
                                </div>
                                <h2 className="text-2xl font-semibold text-neutral-900 dark:text-white mb-3 tracking-tight">Namaste! How can I help?</h2>
                                <p className="text-neutral-500 dark:text-neutral-400 max-w-md mb-8 leading-relaxed text-center">
                                    I am your multilingual regional health assistant. Ask me questions in your preferred language about your uploaded documents.
                                </p>
                            </div>
                        ) : (
                            currentSession?.messages.map((msg, index) => (
                                <div
                                    key={index}
                                    className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    {msg.role === 'assistant' && (
                                        <div className="w-8 h-8 bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-lg flex items-center justify-center text-white flex-shrink-0 mt-1 shadow-lg border border-white/10">
                                            <Bot className="w-4 h-4" />
                                        </div>
                                    )}
                                    <div className="flex flex-col max-w-[85%] lg:max-w-[70%]">
                                        <div
                                            className={`
                                                relative group rounded-2xl px-5 py-3.5 shadow-md
                                                ${msg.role === 'user'
                                                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 rounded-tr-sm'
                                                    : 'bg-transparent text-neutral-900 dark:text-neutral-100 px-0'}
                                            `}
                                        >
                                            <p className="whitespace-pre-wrap leading-relaxed text-[15px]">{msg.content}</p>

                                            {/* TTS Button */}
                                            {msg.role === 'assistant' && (
                                                <button
                                                    onClick={() => playTextToSpeech(msg.content, index)}
                                                    className={`absolute -right-10 top-2 p-2 rounded-lg hover:bg-white/10 transition-colors ${playingMessageIndex === index ? 'text-indigo-400 animate-pulse' : 'text-neutral-500 hover:text-indigo-400'
                                                        }`}
                                                    title="Read aloud"
                                                >
                                                    <Volume2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-neutral-500 mt-1.5 px-1 self-end font-mono">
                                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                    {msg.role === 'user' && (
                                        <div className="w-8 h-8 bg-neutral-100 dark:bg-neutral-800 rounded-lg flex items-center justify-center text-neutral-400 flex-shrink-0 mt-1 overflow-hidden border border-neutral-200 dark:border-white/10">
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
                                <div className="w-8 h-8 bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-lg flex items-center justify-center text-white flex-shrink-0 border border-white/10">
                                    <Bot className="w-4 h-4" />
                                </div>
                                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-5 py-4 shadow-sm backdrop-blur-md">
                                    <div className="flex space-x-1.5">
                                        <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce"></div>
                                        <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                                        <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex justify-center">
                                <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-2 rounded-lg text-sm flex items-center gap-2 backdrop-blur-sm">
                                    <AlertCircle className="w-4 h-4" />
                                    {error}
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Area */}
                    <div className="p-4 bg-transparent">
                        <div className="max-w-3xl mx-auto">
                            <form onSubmit={handleSend} className="bg-white dark:bg-neutral-800 rounded-3xl shadow-lg border border-neutral-200 dark:border-white/5 p-2 flex items-end">
                                <div className="flex-1 flex items-center">
                                    <input
                                        type="text"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        placeholder={isRecording ? "Listening..." : "Ask your regional assistant..."}
                                        className="flex-1 bg-transparent border-none text-neutral-900 dark:text-white placeholder-neutral-500 focus:ring-0 text-sm py-3 px-3"
                                        disabled={sending}
                                    />
                                    <button
                                        type="button"
                                        onClick={isRecording ? stopRecording : startRecording}
                                        className={`p-2 rounded-full transition-all ${isRecording
                                            ? 'text-red-500 bg-red-500/10 hover:bg-red-500/20 animate-pulse'
                                            : 'text-neutral-400 hover:text-indigo-500 dark:hover:text-indigo-400 hover:bg-neutral-100 dark:hover:bg-white/5'
                                            }`}
                                        title={isRecording ? "Stop recording" : "Start recording"}
                                    >
                                        {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                                    </button>
                                </div>
                                <button
                                    type="submit"
                                    disabled={!input.trim() || sending}
                                    className={`p-2 ml-2 rounded-full transition-all duration-200 ${input.trim()
                                        ? 'bg-black dark:bg-white text-white dark:text-black hover:opacity-90'
                                        : 'bg-neutral-200 dark:bg-white/10 text-neutral-400 cursor-not-allowed'
                                        }`}
                                >
                                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                                </button>
                            </form>
                            <p className="text-center text-xs text-neutral-500 dark:text-neutral-400 mt-3 font-medium">
                                AI can make mistakes. Please verify important information.
                            </p>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
