'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from '@/components/Sidebar';
import {
    MessageSquare, Send, Plus, MoreVertical, Search,
    Mic, Bot, User as UserIcon, Trash2, Sparkles, Square, Volume2, AlertCircle, Loader2
} from 'lucide-react';
import { AnalyticsService } from '@/lib/analytics';

interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
}

interface ChatSession {
    id: string;
    title: string;
    messages: Message[];
    createdAt: number;
}

export default function ChatPage() {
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

    // Load sessions from local storage
    useEffect(() => {
        if (user) {
            const savedSessions = localStorage.getItem(`chat_sessions_${user.uid}`);
            if (savedSessions) {
                const parsed = JSON.parse(savedSessions);
                setSessions(parsed);
                if (parsed.length > 0) {
                    setCurrentSessionId(parsed[0].id);
                } else {
                    createNewSession();
                }
            } else {
                createNewSession();
            }
        }
    }, [user]);

    // Save sessions to local storage whenever they change
    useEffect(() => {
        if (user && sessions.length > 0) {
            localStorage.setItem(`chat_sessions_${user.uid}`, JSON.stringify(sessions));
        }
    }, [sessions, user]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [sessions, currentSessionId]);

    const createNewSession = () => {
        const newSession: ChatSession = {
            id: Date.now().toString(),
            title: 'New Chat',
            messages: [],
            createdAt: Date.now(),
        };
        setSessions(prev => [newSession, ...prev]);
        setCurrentSessionId(newSession.id);
    };

    const deleteSession = (e: React.MouseEvent, sessionId: string) => {
        e.stopPropagation();
        const newSessions = sessions.filter(s => s.id !== sessionId);
        setSessions(newSessions);
        if (currentSessionId === sessionId) {
            if (newSessions.length > 0) {
                setCurrentSessionId(newSessions[0].id);
            } else {
                createNewSession();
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
            const response = await fetch('http://localhost:8000/api/speech/stt', {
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
            const response = await fetch('http://localhost:8000/api/speech/tts', {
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

        setSessions(prev => prev.map(session => {
            if (session.id === currentSessionId) {
                const title = session.messages.length === 0 ? userMessageContent.slice(0, 30) + (userMessageContent.length > 30 ? '...' : '') : session.title;
                return {
                    ...session,
                    title,
                    messages: [...session.messages, userMessage]
                };
            }
            return session;
        }));

        // Track analytics
        if (user) {
            AnalyticsService.logEvent('New Chat Message', user.displayName || user.email || 'User', 'info');
            AnalyticsService.incrementStat('totalChats');
            AnalyticsService.trackKeyword(userMessageContent);
        }

        try {
            const token = 'getIdToken' in user && typeof user.getIdToken === 'function'
                ? await user.getIdToken()
                : 'mock-token';
            const response = await apiClient.sendMessage(userMessageContent, currentSessionId, token) as any;

            const aiMessage: Message = { role: 'assistant', content: response.response, timestamp: Date.now() };

            setSessions(prev => prev.map(session => {
                if (session.id === currentSessionId) {
                    return {
                        ...session,
                        messages: [...session.messages, aiMessage]
                    };
                }
                return session;
            }));
        } catch (error) {
            console.error('Failed to send message:', error);
            const errorMessage: Message = { role: 'assistant', content: 'Sorry, I encountered an error. Please check your connection.', timestamp: Date.now() };
            setSessions(prev => prev.map(session => {
                if (session.id === currentSessionId) {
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

    const currentSession = sessions.find(s => s.id === currentSessionId);

    return (
        <div className="flex h-screen bg-gray-50 font-sans text-gray-900">
            <Sidebar />
            <main className="lg:pl-64 w-full flex h-full">
                {/* Left: Recent Chats List (Hidden on mobile if chat active, but for now we'll keep it simple) */}
                <div className="w-80 border-r border-gray-200 bg-white hidden xl:flex flex-col">
                    <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 className="font-bold text-gray-900">Recent Chats</h2>
                        <button onClick={createNewSession} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors">
                            <Plus className="w-5 h-5" />
                        </button>
                    </div>
                    <div className="p-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search chats..."
                                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-1">
                        {sessions.map(session => (
                            <div
                                key={session.id}
                                onClick={() => setCurrentSessionId(session.id)}
                                className={`
                                    group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all
                                    ${currentSessionId === session.id
                                        ? 'bg-blue-50 text-blue-700'
                                        : 'hover:bg-gray-50 text-gray-600'}
                                `}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <MessageSquare className={`w-4 h-4 flex-shrink-0 ${currentSessionId === session.id ? 'text-blue-600' : 'text-gray-400'}`} />
                                    <div className="flex flex-col min-w-0">
                                        <span className="truncate text-sm font-medium">{session.title}</span>
                                        <span className="text-xs opacity-70 truncate">
                                            {session.messages.length > 0 ? session.messages[session.messages.length - 1].content : 'New Chat'}
                                        </span>
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => deleteSession(e, session.id)}
                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition-all"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right: Active Chat */}
                <div className="flex-1 flex flex-col bg-gray-50 relative">
                    {/* Chat Header */}
                    <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white shadow-sm">
                                <Bot className="w-6 h-6" />
                            </div>
                            <div>
                                <h1 className="font-bold text-gray-900">{currentSession?.title || 'New Chat'}</h1>
                                <p className="text-xs text-green-600 flex items-center gap-1">
                                    <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                                    Online • BioMistral AI
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <select
                                value={language}
                                onChange={(e) => setLanguage(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-gray-200 bg-gray-50 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            >
                                <option value="en-IN">English (India)</option>
                                <option value="hi-IN">Hindi</option>
                                <option value="ta-IN">Tamil</option>
                                <option value="te-IN">Telugu</option>
                                <option value="bn-IN">Bengali</option>
                                <option value="kn-IN">Kannada</option>
                                <option value="ml-IN">Malayalam</option>
                                <option value="mr-IN">Marathi</option>
                                <option value="gu-IN">Gujarati</option>
                            </select>
                            <button className="p-2 text-gray-400 hover:bg-gray-50 rounded-lg">
                                <MoreVertical className="w-5 h-5" />
                            </button>
                        </div>
                    </header>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                        {currentSession?.messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center p-8">
                                <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mb-6">
                                    <Sparkles className="w-8 h-8 text-blue-600" />
                                </div>
                                <h2 className="text-2xl font-bold text-gray-900 mb-2">How can I help you today?</h2>
                                <p className="text-gray-500 max-w-md mb-8">
                                    I can analyze medical reports, check symptoms, or help you find nearby hospitals.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl w-full">
                                    {['Analyze my blood report', 'Symptoms of flu', 'Find a cardiologist', 'Healthy diet tips'].map((prompt) => (
                                        <button
                                            key={prompt}
                                            onClick={() => setInput(prompt)}
                                            className="p-4 bg-white border border-gray-200 rounded-xl text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600 hover:shadow-sm transition-all text-left"
                                        >
                                            {prompt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            currentSession?.messages.map((msg, index) => (
                                <div
                                    key={index}
                                    className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    {msg.role === 'assistant' && (
                                        <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white flex-shrink-0 mt-1">
                                            <Bot className="w-5 h-5" />
                                        </div>
                                    )}
                                    <div className="flex flex-col max-w-[85%] lg:max-w-[70%]">
                                        <div
                                            className={`
                                                relative group rounded-2xl px-5 py-3.5 shadow-sm
                                                ${msg.role === 'user'
                                                    ? 'bg-blue-600 text-white rounded-tr-sm'
                                                    : 'bg-white text-gray-800 border border-gray-100 rounded-tl-sm'}
                                            `}
                                        >
                                            <p className="whitespace-pre-wrap leading-relaxed text-[15px]">{msg.content}</p>

                                            {/* TTS Button */}
                                            {msg.role === 'assistant' && (
                                                <button
                                                    onClick={() => playTextToSpeech(msg.content, index)}
                                                    className={`absolute -right-8 top-2 p-1.5 rounded-full hover:bg-gray-100 transition-colors ${playingMessageIndex === index ? 'text-blue-600 animate-pulse' : 'text-gray-400'
                                                        }`}
                                                    title="Read aloud"
                                                >
                                                    <Volume2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    {msg.role === 'user' && (
                                        <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center text-gray-500 flex-shrink-0 mt-1 overflow-hidden">
                                            {user.photoURL ? (
                                                <img src={user.photoURL} alt="User" className="w-full h-full object-cover" />
                                            ) : (
                                                <UserIcon className="w-5 h-5" />
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                        {sending && (
                            <div className="flex gap-4">
                                <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white flex-shrink-0">
                                    <Bot className="w-5 h-5" />
                                </div>
                                <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-5 py-4 shadow-sm">
                                    <div className="flex space-x-2">
                                        <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></div>
                                        <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                                        <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex justify-center">
                                <div className="bg-red-50 text-red-600 px-4 py-2 rounded-lg text-sm flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4" />
                                    {error}
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Area */}
                    <div className="p-4 bg-white border-t border-gray-200">
                        <div className="max-w-4xl mx-auto">
                            {/* Quick Prompts */}
                            {(currentSession?.messages?.length ?? 0) > 0 && (
                                <div className="flex gap-2 mb-3 overflow-x-auto pb-1 scrollbar-hide">
                                    {['Summarize this', 'Explain in simple terms', 'What should I do next?'].map(p => (
                                        <button
                                            key={p}
                                            onClick={() => setInput(p)}
                                            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-medium rounded-full whitespace-nowrap transition-colors"
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            )}

                            <form onSubmit={handleSend} className="relative flex items-center gap-2">
                                <div className="relative flex-1">
                                    <input
                                        type="text"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        placeholder={isRecording ? "Listening..." : "Type your health question..."}
                                        className={`w-full pl-4 pr-12 py-3.5 bg-gray-50 border ${isRecording ? 'border-red-500 ring-2 ring-red-100' : 'border-gray-200'
                                            } rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm`}
                                        disabled={sending}
                                    />
                                    <button
                                        type="button"
                                        onClick={isRecording ? stopRecording : startRecording}
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors ${isRecording
                                            ? 'text-red-600 hover:bg-red-50 animate-pulse'
                                            : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'
                                            }`}
                                        title={isRecording ? "Stop recording" : "Start recording"}
                                    >
                                        {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                                    </button>
                                </div>
                                <button
                                    type="submit"
                                    disabled={!input.trim() || sending}
                                    className="p-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md shadow-blue-200 disabled:opacity-50 disabled:shadow-none transition-all hover:scale-105 active:scale-95"
                                >
                                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                                </button>
                            </form>
                            <p className="text-center text-xs text-gray-400 mt-2">
                                AI can make mistakes. Please consult a doctor for medical advice.
                            </p>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
