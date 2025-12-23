'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import {
    MessageSquare, FileText, Activity, MapPin, Plus, ArrowRight,
    Search, Bell, Settings, LogOut, ChevronRight
} from 'lucide-react';
import { Meteors } from '@/components/ui/Meteors';

export default function DashboardPage() {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        chats: 0,
        reports: 0,
        hospitals: 0
    });
    const router = useRouter();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                setUser(user);
                await AnalyticsService.trackSessionStart(user.uid);
                // Mock stats loading
                setStats({ chats: 12, reports: 5, hospitals: 3 });
            } else {
                router.push('/login');
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [router]);

    if (loading) return null;

    return (
        <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20">
            <Sidebar />

            <main className="lg:pl-64 w-full min-h-screen relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />

                {/* Header */}
                <header className="px-8 py-6 flex justify-between items-center border-b border-border bg-background/50 backdrop-blur-xl sticky top-0 z-20">
                    <div>
                        <h1 className="text-xl font-bold">Dashboard</h1>
                        <p className="text-neutral-500 text-sm">Welcome back, {user?.displayName?.split(' ')[0]}</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <button className="p-2 rounded-full hover:bg-white/5 text-neutral-400 hover:text-white transition-colors">
                            <Search className="w-5 h-5" />
                        </button>
                        <button className="p-2 rounded-full hover:bg-white/5 text-neutral-400 hover:text-white transition-colors relative">
                            <Bell className="w-5 h-5" />
                            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border border-black"></span>
                        </button>
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 border border-white/10"></div>
                    </div>
                </header>

                <div className="p-8 max-w-7xl mx-auto space-y-8">

                    {/* Welcome Banner */}
                    <div className="relative rounded-3xl overflow-hidden glass-card p-8 md:p-12 group">
                        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-purple-600/20 opacity-50 group-hover:opacity-70 transition-opacity duration-500" />
                        <Meteors number={15} />

                        <div className="relative z-10 max-w-2xl">
                            <h2 className="text-3xl md:text-4xl font-bold text-neutral-900 dark:text-white mb-4">
                                Ready to assist you today.
                            </h2>
                            <p className="text-neutral-600 dark:text-neutral-400 text-lg mb-8">
                                Analyze medical reports, find specialists, or chat with your health assistant using our advanced AI models.
                            </p>
                            <div className="flex flex-wrap gap-4">
                                <button
                                    onClick={() => router.push('/chat')}
                                    className="px-6 py-3 bg-neutral-900 dark:bg-white text-white dark:text-black font-semibold rounded-xl hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors flex items-center gap-2"
                                >
                                    <MessageSquare className="w-4 h-4" />
                                    New Chat
                                </button>
                                <button
                                    onClick={() => router.push('/reports')}
                                    className="px-6 py-3 bg-white/50 dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-white font-medium rounded-xl hover:bg-white/80 dark:hover:bg-white/10 transition-colors flex items-center gap-2"
                                >
                                    <FileText className="w-4 h-4" />
                                    Analyze Report
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[
                            { label: 'Total Chats', value: stats.chats, icon: MessageSquare, color: 'text-blue-500 dark:text-blue-400' },
                            { label: 'Reports Analyzed', value: stats.reports, icon: FileText, color: 'text-purple-500 dark:text-purple-400' },
                            { label: 'Hospitals Found', value: stats.hospitals, icon: MapPin, color: 'text-green-500 dark:text-green-400' }
                        ].map((stat, idx) => (
                            <div key={idx} className="glass-card rounded-2xl p-6 hover:bg-neutral-50 dark:hover:bg-white/[0.03] transition-colors group">
                                <div className="flex justify-between items-start mb-4">
                                    <div className={`p-3 rounded-xl bg-neutral-200 dark:bg-white/5 ${stat.color} group-hover:scale-110 transition-transform`}>
                                        <stat.icon className="w-6 h-6" />
                                    </div>

                                    <span className="text-xs font-mono text-neutral-500 bg-neutral-100 dark:bg-white/5 px-2 py-1 rounded-full">+2 this week</span>
                                </div>
                                <h3 className="text-3xl font-bold text-neutral-900 dark:text-white mb-1">{stat.value}</h3>
                                <p className="text-neutral-500 text-sm">{stat.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Recent Activity */}
                    <div className="glass-card rounded-3xl p-8">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold text-neutral-900 dark:text-white">Recent Activity</h3>
                            <button className="text-xs font-medium text-neutral-400 hover:text-white transition-colors">View All</button>
                        </div>

                        <div className="relative border-l border-neutral-200 dark:border-white/10 ml-3 space-y-8 pl-8 py-2">
                            {[
                                { title: 'New chat started', time: '2 hours ago', desc: 'General health inquiry' },
                                { title: 'Report analyzed', time: 'Yesterday', desc: 'Blood work results.pdf' },
                                { title: 'Hospital search', time: '2 days ago', desc: 'Cardiologists in San Francisco' }
                            ].map((item, idx) => (
                                <div key={idx} className="relative">
                                    <div className="absolute -left-[39px] top-1 w-5 h-5 rounded-full bg-white dark:bg-black border-2 border-neutral-300 dark:border-neutral-800 flex items-center justify-center">
                                        <div className="w-1.5 h-1.5 bg-neutral-400 dark:bg-neutral-500 rounded-full" />
                                    </div>
                                    <h4 className="text-sm font-medium text-neutral-900 dark:text-white">{item.title}</h4>
                                    <p className="text-xs text-neutral-500 mt-1">{item.desc} • {item.time}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </main >
        </div >
    );
}
