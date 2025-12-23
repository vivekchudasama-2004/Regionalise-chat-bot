'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { client, databases } from '@/lib/appwrite';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import { Send, Bot, User as UserIcon, Loader2, Plus, MessageSquare, Mic, Image as ImageIcon, Paperclip, Sparkles, ArrowRight } from 'lucide-react';
import { ID, Query } from 'appwrite';

interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    $id?: string;
}

const DATABASE_ID = 'health-app-db';
const COLLECTION_ID = 'messages';

export default function ChatPage() {
    const { user, loading } = useAuth();
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [isSending, setIsSending] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    // Fetch initial messages and subscribe
    useEffect(() => {
        if (!user) return;

        const fetchMessages = async () => {
            try {
                const response = await databases.listDocuments(
                    DATABASE_ID,
                    COLLECTION_ID,
                    [
                        Query.equal('userId', user.uid),
                        Query.orderAsc('timestamp'),
                        Query.limit(100)
                    ]
                );

                const loadedMessages = response.documents.map(doc => ({
                    role: doc.role as 'user' | 'assistant',
                    content: doc.content,
                    timestamp: new Date(doc.timestamp),
                    $id: doc.$id
                }));
                setMessages(loadedMessages);
            } catch (error) {
                console.error("Failed to load messages", error);
            }
        };

        fetchMessages();

        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${COLLECTION_ID}.documents`,
            (response) => {
                const payload = response.payload as any;
                if (payload.userId === user.uid) { // Simple client-side filtering check
                    // Check if message already exists
                    setMessages(prev => {
                        if (prev.find(msg => msg.$id === payload.$id)) return prev;
                        return [...prev, {
                            role: payload.role as 'user' | 'assistant',
                            content: payload.content,
                            timestamp: new Date(payload.timestamp),
                            $id: payload.$id
                        }];
                    });
                }
            }
        );

        return () => {
            unsubscribe();
        };
    }, [user]);


    const handleSend = async () => {
        if (!input.trim() || !user || isSending) return;

        const userMessage = input.trim();
        setInput('');
        // Optimistic update
        const tempId = Date.now().toString();
        setMessages(prev => [...prev, { role: 'user', content: userMessage, timestamp: new Date(), $id: tempId }]);
        setIsSending(true);

        try {
            // Save User Message to Appwrite
            await databases.createDocument(
                DATABASE_ID,
                COLLECTION_ID,
                ID.unique(),
                {
                    userId: user.uid,
                    role: 'user',
                    content: userMessage,
                    timestamp: new Date().toISOString()
                }
            );

            // Fetch AI Response (via Next.js API route / Flask backend)
            // Note: In a real app, the backend should save the "assistant" message to Appwrite.
            // If the backend doesn't do that, we save it here manually.
            const response: any = await apiClient.sendMessage(userMessage, "default-session", "user-token-placeholder"); // Token logic might differ for Appwrite

            if (response.error) {
                throw new Error(response.error);
            }

            const aiContent = response.response || "I apologize, but I couldn't process your request.";

            // Save AI Message to Appwrite
            await databases.createDocument(
                DATABASE_ID,
                COLLECTION_ID,
                ID.unique(),
                {
                    userId: user.uid,
                    role: 'assistant',
                    content: aiContent,
                    timestamp: new Date().toISOString()
                }
            );

            // No need to setMessages manually if subscription is working, but safety net:
            setMessages(prev => [...prev, { role: 'assistant', content: aiContent, timestamp: new Date() }]);

            AnalyticsService.incrementStat('totalChats');

        } catch (error) {
            console.error('Chat error:', error);
            setMessages(prev => [...prev, {
                role: 'assistant',
                content: "I'm having trouble connecting to the server. Please check your connection.",
                timestamp: new Date()
            }]);
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="flex h-screen bg-white dark:bg-black text-foreground font-sans overflow-hidden">
            <Sidebar />

            <main className="lg:pl-64 w-full flex flex-col h-full relative">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />
                <div className="absolute top-0 right-0 p-20 bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />

                {/* Chat Header */}
                <header className="h-16 border-b border-neutral-200 dark:border-white/5 bg-white/50 dark:bg-black/50 backdrop-blur-xl flex items-center justify-between px-6 z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-white/10 flex items-center justify-center border border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-white">
                            <Bot className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="font-semibold text-neutral-900 dark:text-white text-sm">Health Assistant</h2>
                            <div className="flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></span>
                                <span className="text-xs text-neutral-500 dark:text-neutral-400">Online & Ready</span>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
                    {messages.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 min-h-full">
                            <div className="w-12 h-12 rounded-full bg-white dark:bg-white/10 flex items-center justify-center mb-6 shadow-sm">
                                <Bot className="w-6 h-6 text-neutral-900 dark:text-white" />
                            </div>
                            <h2 className="text-2xl font-semibold text-neutral-900 dark:text-white mb-8">How can I help you today?</h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl">
                                {['Interpret my blood test results', 'Find a cardiologist nearby', 'What are symptoms of flu?', 'Create a diet plan'].map((prompt, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => setInput(prompt)}
                                        className="text-left p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-neutral-50 dark:hover:bg-white/10 transition-colors text-sm text-neutral-600 dark:text-neutral-300"
                                    >
                                        {prompt}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        messages.map((msg, idx) => (
                            <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in-up`}>
                                {msg.role === 'assistant' && (
                                    <div className="w-8 h-8 rounded-full bg-white dark:bg-white/10 border border-neutral-200 dark:border-white/5 flex items-center justify-center flex-shrink-0 mt-1">
                                        <Bot className="w-4 h-4 text-neutral-900 dark:text-white" />
                                    </div>
                                )}

                                <div className={`max-w-[80%] md:max-w-[60%] rounded-2xl px-5 py-3 text-sm leading-relaxed ${msg.role === 'user'
                                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                                    : 'bg-transparent text-neutral-900 dark:text-neutral-100 px-0'
                                    }`}>
                                    {msg.content}
                                </div>

                                {msg.role === 'user' && (
                                    <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/5 flex items-center justify-center flex-shrink-0 mt-1">
                                        <UserIcon className="w-4 h-4 text-neutral-500" />
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                    {isSending && (
                        <div className="flex gap-4">
                            <div className="w-8 h-8 rounded-full bg-white dark:bg-white/10 border border-neutral-200 dark:border-white/5 flex items-center justify-center flex-shrink-0 mt-1">
                                <Bot className="w-4 h-4 text-neutral-900 dark:text-white" />
                            </div>
                            <div className="flex items-center gap-1 mt-3">
                                <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce"></span>
                                <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce delay-75"></span>
                                <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce delay-150"></span>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <div className="p-4 bg-transparent">
                    <div className="max-w-3xl mx-auto">
                        <div className="bg-white dark:bg-neutral-800 rounded-3xl shadow-lg border border-neutral-200 dark:border-white/5 p-2 flex items-end">
                            <button className="p-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white transition-colors rounded-full hover:bg-neutral-100 dark:hover:bg-white/5 mb-0.5">
                                <Paperclip className="w-5 h-5" />
                            </button>
                            <textarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSend();
                                    }
                                }}
                                placeholder="Message Health Assistant..."
                                className="flex-1 bg-transparent border-none text-neutral-900 dark:text-white placeholder-neutral-500 focus:ring-0 text-sm py-3 px-3 max-h-32 resize-none"
                                disabled={isSending}
                                rows={1}
                                style={{ minHeight: '44px' }}
                            />
                            <div className="flex items-center gap-1 mb-0.5">
                                <button className="p-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white transition-colors rounded-full hover:bg-neutral-100 dark:hover:bg-white/5">
                                    <Mic className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={handleSend}
                                    disabled={!input.trim() || isSending}
                                    className={`p-2 rounded-full transition-all duration-200 ${input.trim()
                                        ? 'bg-black dark:bg-white text-white dark:text-black'
                                        : 'bg-neutral-200 dark:bg-white/10 text-neutral-400 cursor-not-allowed'
                                        }`}
                                >
                                    <ArrowRight className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        <div className="text-center mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                            Health AI can make mistakes. Consider checking important information.
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
