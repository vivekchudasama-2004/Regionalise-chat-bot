'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import Sidebar from '@/components/Sidebar';
import { databases } from '@/lib/appwrite';
import { Query } from 'appwrite';
import {
    MessageSquare, FileText, MapPin, ArrowRight, TrendingUp, Sparkles, Clock, Bell
} from 'lucide-react';

// Configuration from other pages
const CHAT_DB_ID = '693718fa0035792b67ac';
const CHAT_COLLECTION_ID = 'ai_chats';
const REPORT_DB_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'health-app-db';
const REPORT_COLLECTION_ID = process.env.NEXT_PUBLIC_APPWRITE_COLLECTION_ID || 'reports';

export default function DashboardPage() {
    const { user, loading } = useAuth();
    const { t } = useLanguage();
    const [stats, setStats] = useState({
        chats: { value: 0, delta: 0 },
        reports: { value: 0, delta: 0 },
        hospitals: { value: 0, delta: 0 }
    });
    const [greeting, setGreeting] = useState('');
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
            return;
        }

        // Set dynamic greeting
        const hour = new Date().getHours();
        if (hour < 12) setGreeting(t('dashboard.greeting.morning'));
        else if (hour < 17) setGreeting(t('dashboard.greeting.afternoon'));
        else setGreeting(t('dashboard.greeting.evening'));

        // Fetch Dynamic Stats
        const fetchStats = async () => {
            if (!user) return;

            try {
                const now = new Date();
                const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

                // 1. CHATS
                const chatsTotal = await databases.listDocuments(
                    CHAT_DB_ID,
                    CHAT_COLLECTION_ID,
                    [Query.equal('userId', user.uid), Query.limit(1)]
                );
                const chatsWeek = await databases.listDocuments(
                    CHAT_DB_ID,
                    CHAT_COLLECTION_ID,
                    [
                        Query.equal('userId', user.uid),
                        Query.greaterThan('createdAt', oneWeekAgo),
                        Query.limit(100)
                    ]
                );

                // 2. REPORTS
                const reportsTotal = await databases.listDocuments(
                    REPORT_DB_ID,
                    REPORT_COLLECTION_ID,
                    [Query.equal('userId', user.uid), Query.limit(1)]
                );
                const reportsWeek = await databases.listDocuments(
                    REPORT_DB_ID,
                    REPORT_COLLECTION_ID,
                    [
                        Query.equal('userId', user.uid),
                        Query.greaterThan('timestamp', oneWeekAgo),
                        Query.limit(100)
                    ]
                );

                // 3. HOSPITALS (Mock/Local)
                setStats({
                    chats: { value: chatsTotal.total, delta: chatsWeek.total },
                    reports: { value: reportsTotal.total, delta: reportsWeek.total },
                    hospitals: { value: 0, delta: 0 }
                });

            } catch (error) {
                console.error("Failed to fetch dashboard stats", error);
            }
        };

        fetchStats();

    }, [user, loading, router, t]);

    if (loading) return null;

    const quickActions = [
        {
            title: t('dashboard.quick_actions.chat.title'),
            description: t('dashboard.quick_actions.chat.desc'),
            icon: MessageSquare,
            href: '/chat',
            glowClass: 'glow-on-hover-blue'
        },
        {
            title: t('dashboard.quick_actions.analyze.title'),
            description: t('dashboard.quick_actions.analyze.desc'),
            icon: FileText,
            href: '/reports',
            glowClass: 'glow-on-hover-purple'
        },
        {
            title: t('dashboard.quick_actions.find.title'),
            description: t('dashboard.quick_actions.find.desc'),
            icon: MapPin,
            href: '/hospitals',
            glowClass: 'glow-on-hover-teal'
        }
    ];

    const recentActivity = [
        { title: t('dashboard.recent_activity.new_chat'), time: '2 hours ago', desc: 'General health inquiry', icon: MessageSquare },
        { title: t('dashboard.recent_activity.report_analyzed'), time: 'Yesterday', desc: 'Blood work results.pdf', icon: FileText },
        { title: t('dashboard.recent_activity.hospital_search'), time: '2 days ago', desc: 'Cardiologists nearby', icon: MapPin }
    ];

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] transition-colors duration-500">
            <Sidebar />

            <main className="lg:pl-64 min-h-screen bg-grid-pattern">
                {/* Header */}
                <header className="px-6 lg:px-8 py-5 glass-panel sticky top-0 z-20 border-b-0 border-b border-border/50">
                    <div className="max-w-6xl mx-auto flex justify-between items-center">
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                {greeting}
                                <span className="inline-block animate-float text-2xl">👋</span>
                            </h1>
                            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">{user?.displayName || 'User'}</p>
                        </div>
                        <div className="flex items-center gap-4">
                            <button className="relative p-2.5 glass-card hover:bg-slate-100 dark:hover:bg-white/10 transition-all">
                                <Bell className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                                <span className="absolute top-2 right-2 w-2 h-2 bg-teal-500 rounded-full border border-white dark:border-[#0f172a]" />
                            </button>
                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center text-white font-bold shadow-lg shadow-teal-500/25 hover:shadow-teal-500/40 transition-all duration-300 hover:scale-105 cursor-pointer">
                                {user?.displayName?.charAt(0) || 'U'}
                            </div>
                        </div>
                    </div>
                </header>

                <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-8">
                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {[
                            { label: t('dashboard.stats.chats'), value: stats.chats.value, icon: MessageSquare, gradient: 'from-blue-500 to-cyan-500', delta: `+${stats.chats.delta}` },
                            { label: t('dashboard.stats.reports'), value: stats.reports.value, icon: FileText, gradient: 'from-purple-500 to-pink-500', delta: `+${stats.reports.delta}` },
                            { label: t('dashboard.stats.hospitals'), value: stats.hospitals.value, icon: MapPin, gradient: 'from-teal-500 to-emerald-500', delta: `+${stats.hospitals.delta}` }
                        ].map((stat, idx) => (
                            <div
                                key={idx}
                                className="glass-card p-6 card-hover"
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center text-white shadow-lg`}>
                                        <stat.icon className="w-6 h-6" />
                                    </div>
                                    <div className="flex items-center gap-1 text-xs font-medium text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-100 dark:border-teal-500/20">
                                        <TrendingUp className="w-3 h-3" />
                                        {stat.delta} {t('dashboard.stats.this_week')}
                                    </div>
                                </div>
                                <p className="text-3xl font-bold text-slate-900 dark:text-white mb-1 tabular-nums">{stat.value}</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">{stat.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Quick Actions */}
                    <div>
                        <div className="flex items-center gap-2 mb-5">
                            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center">
                                <Sparkles className="w-3.5 h-3.5 text-white" />
                            </div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('dashboard.quick_actions.title')}</h2>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                            {quickActions.map((action, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => router.push(action.href)}
                                    className={`group glass-card p-6 text-left transition-all duration-300 ${action.glowClass}`}
                                >
                                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-electric-blue flex items-center justify-center text-white mb-5 shadow-lg group-hover:scale-110 group-hover:rotate-3 transition-all duration-500">
                                        <action.icon className="w-7 h-7" />
                                    </div>
                                    <h3 className="font-bold text-slate-900 dark:text-white mb-1 text-lg group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">{action.title}</h3>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">{action.description}</p>
                                    <div className="flex items-center gap-1 text-sm font-semibold text-teal-600 dark:text-teal-400 group-hover:gap-2 transition-all duration-300">
                                        {t('dashboard.quick_actions.get_started')}
                                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Recent Activity */}
                    <div className="glass-card p-6">
                        <div className="flex justify-between items-center mb-6">
                            <div className="flex items-center gap-2">
                                <Clock className="w-5 h-5 text-slate-400" />
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('dashboard.recent_activity.title')}</h2>
                            </div>
                            <button className="text-sm text-teal-600 dark:text-teal-400 font-medium hover:text-teal-700 dark:hover:text-teal-300 transition-colors duration-300">
                                {t('dashboard.recent_activity.view_all')}
                            </button>
                        </div>

                        <div className="space-y-2">
                            {recentActivity.map((item, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center gap-4 p-4 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-all duration-300 group cursor-pointer border border-transparent hover:border-slate-100 dark:hover:border-white/5"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/10 to-blue-500/10 dark:from-teal-500/20 dark:to-blue-500/20 border border-teal-100 dark:border-white/5 flex items-center justify-center flex-shrink-0 group-hover:scale-110 group-hover:border-teal-200 dark:group-hover:border-teal-500/30 transition-all duration-300">
                                        <item.icon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-semibold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">{item.title}</h4>
                                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{item.desc}</p>
                                    </div>
                                    <span className="text-xs text-slate-400 flex-shrink-0 tabular-nums">{item.time}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
