'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/model/auth-context';
import { useLanguage } from '@/components/chat/model/language-context';
import type { TranslationKey } from '@/shared/lib/i18n/translations';
import { formatDate, plural } from '@/shared/lib/i18n/format';
import Sidebar from '@/layout/Sidebar';
import { databases } from '@/shared/lib/appwrite/client';
import { Query } from 'appwrite';
import {
    MessageSquare, FileText, MapPin, ArrowRight, TrendingUp, Sparkles, Clock
} from 'lucide-react';

import { SkeletonDashboard } from '@/shared/components/Skeleton';
import Breadcrumb from '@/shared/components/Breadcrumb';
import Sparkline from '@/shared/components/Sparkline';
import { bucketByDay, weeklyDelta, virtualWindow } from '@/shared/lib/utils/activity-stats';

// Configuration from other pages
const CHAT_DB_ID = '693718fa0035792b67ac';
const CHAT_COLLECTION_ID = 'ai_chats';
const REPORT_DB_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || '693718fa0035792b67ac';
const REPORT_COLLECTION_ID = process.env.NEXT_PUBLIC_APPWRITE_COLLECTION_ID || 'reports';

// Locale-aware relative time. The previous inline copy duplicated
// lib/chat/time.ts and always emitted English ("3 hours ago") plus a
// host-locale date for anything older than a week.
//
// Pure module-level helper: callers pass the active translator + locale so the
// function stays testable and free of hidden context dependencies.
type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function formatRelativeTime(
    dateString: string,
    t: Translate,
    language: string,
): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return t('dashboard.time.just_now');
    if (diffMins < 60) return plural({ one: t('dashboard.time.minute_ago'), other: t('dashboard.time.minutes_ago') }, diffMins, language);
    if (diffHours < 24) return plural({ one: t('dashboard.time.hour_ago'), other: t('dashboard.time.hours_ago') }, diffHours, language);
    if (diffDays === 1) return t('dashboard.time.yesterday');
    if (diffDays < 7) return plural({ one: t('dashboard.time.day_ago'), other: t('dashboard.time.days_ago') }, diffDays, language);
    return formatDate(date, language);
}

interface RecentActivityItem {
    id: string;
    title: string;
    time: string;
    timestamp: string;
    desc: string;
    icon: any;
    type: 'chat' | 'report' | 'hospital';
}

type StatKey = 'chats' | 'reports' | 'hospitals';

const ACTIVITY_ITEM_HEIGHT = 76;
const ACTIVITY_VIEWPORT_HEIGHT = 380;

function VirtualActivityList({
    items,
    onNavigate,
}: {
    items: RecentActivityItem[];
    onNavigate: (item: RecentActivityItem) => void;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [scrollTop, setScrollTop] = useState(0);

    const handleScroll = useCallback(() => {
        if (containerRef.current) setScrollTop(containerRef.current.scrollTop);
    }, []);

    const { start, end } = useMemo(
        () =>
            virtualWindow(
                scrollTop,
                ACTIVITY_VIEWPORT_HEIGHT,
                ACTIVITY_ITEM_HEIGHT,
                items.length
            ),
        [scrollTop, items.length]
    );

    const visible = items.slice(start, end);
    const totalHeight = items.length * ACTIVITY_ITEM_HEIGHT;
    const offsetY = start * ACTIVITY_ITEM_HEIGHT;

    if (items.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                <Clock className="w-12 h-12 mb-3 opacity-30" />
                <p className="text-sm font-medium">No recent activity</p>
                <p className="text-xs mt-1">Start a chat or analyze a report to see activity here</p>
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            onScroll={handleScroll}
            role="list"
            aria-label="Recent activity"
            className="overflow-y-auto rounded-xl"
            style={{ maxHeight: ACTIVITY_VIEWPORT_HEIGHT }}
        >
            <div style={{ height: totalHeight, position: 'relative' }}>
                <div style={{ transform: `translateY(${offsetY}px)` }}>
                    {visible.map((item) => (
                        <div
                            key={item.id}
                            role="listitem"
                            onClick={() => onNavigate(item)}
                            style={{ height: ACTIVITY_ITEM_HEIGHT }}
                            className="flex items-center gap-4 px-4 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-all duration-300 group cursor-pointer border border-transparent hover:border-slate-100 dark:hover:border-white/5"
                        >
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/10 to-blue-500/10 dark:from-teal-500/20 dark:to-blue-500/20 border border-teal-100 dark:border-white/5 flex items-center justify-center flex-shrink-0 group-hover:scale-110 group-hover:border-teal-200 dark:group-hover:border-teal-500/30 transition-all duration-300">
                                <item.icon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="font-semibold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">{item.title}</h4>
                                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 truncate">{item.desc}</p>
                            </div>
                            <span className="text-xs text-slate-400 flex-shrink-0 tabular-nums">{item.time}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function DashboardPage() {
    const { user, loading } = useAuth();
    const { t, language } = useLanguage();
    const [stats, setStats] = useState({
        chats: { value: 0, delta: 0, trend: [0, 0, 0, 0, 0, 0, 0] as number[] },
        reports: { value: 0, delta: 0, trend: [0, 0, 0, 0, 0, 0, 0] as number[] },
        hospitals: { value: 0, delta: 0, trend: [0, 0, 0, 0, 0, 0, 0] as number[] }
    });
    const [selectedStat, setSelectedStat] = useState<StatKey>('chats');
    const [greeting, setGreeting] = useState('');
    const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
    const [activityLoading, setActivityLoading] = useState(true);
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

        // Fetch Dynamic Stats and Recent Activity
        const fetchData = async () => {
            if (!user) return;

            const activities: RecentActivityItem[] = [];
            let chatsTotal = 0, chatsWeek = 0;
            let reportsTotal = 0, reportsWeek = 0;
            let chatStamps: string[] = [];
            let reportStamps: string[] = [];

            // Fetch chats with error handling
            try {
                const chatsTotalRes = await databases.listDocuments(
                    CHAT_DB_ID,
                    CHAT_COLLECTION_ID,
                    [Query.equal('userId', user.uid), Query.limit(1)]
                );
                chatsTotal = chatsTotalRes.total;

                // Fetch recent chats for activity + real per-day trend (single query)
                const recentChats = await databases.listDocuments(
                    CHAT_DB_ID,
                    CHAT_COLLECTION_ID,
                    [
                        Query.equal('userId', user.uid),
                        Query.orderDesc('$createdAt'),
                        Query.limit(25)
                    ]
                );

                chatStamps = recentChats.documents.map(
                    (c: any) => c.createdAt || c.$createdAt
                );
                recentChats.documents.slice(0, 5).forEach((chat: any) => {
                    activities.push({
                        id: chat.$id,
                        title: t('dashboard.recent_activity.new_chat'),
                        time: formatRelativeTime(chat.createdAt || chat.$createdAt, t, language),
                        timestamp: chat.createdAt || chat.$createdAt,
                        desc: chat.title || 'Health conversation',
                        icon: MessageSquare,
                        type: 'chat'
                    });
                });

                // Count chats from this week
                const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
                try {
                    const chatsWeekRes = await databases.listDocuments(
                        CHAT_DB_ID,
                        CHAT_COLLECTION_ID,
                        [
                            Query.equal('userId', user.uid),
                            Query.greaterThan('$createdAt', oneWeekAgo),
                            Query.limit(100)
                        ]
                    );
                    chatsWeek = chatsWeekRes.total;
                } catch (e) {
                    console.log("Failed to fetch weekly chats (index may be missing)", e);
                    // Fallback: derive weekly count from the real per-day buckets
                    chatsWeek = bucketByDay(chatStamps).reduce((a, b) => a + b, 0);
                }

            } catch (error: any) {
                console.error("Failed to fetch chats", error);
            }

            // Fetch reports with error handling
            try {
                const reportsTotalRes = await databases.listDocuments(
                    REPORT_DB_ID,
                    REPORT_COLLECTION_ID,
                    [Query.equal('userId', user.uid), Query.limit(1)]
                );
                reportsTotal = reportsTotalRes.total;

                // Fetch recent reports for activity + real per-day trend (single query)
                const recentReports = await databases.listDocuments(
                    REPORT_DB_ID,
                    REPORT_COLLECTION_ID,
                    [
                        Query.equal('userId', user.uid),
                        Query.orderDesc('$createdAt'),
                        Query.limit(25)
                    ]
                );

                reportStamps = recentReports.documents.map(
                    (r: any) => r.timestamp || r.$createdAt
                );
                recentReports.documents.slice(0, 5).forEach((report: any) => {
                    activities.push({
                        id: report.$id,
                        title: t('dashboard.recent_activity.report_analyzed'),
                        time: formatRelativeTime(report.timestamp || report.$createdAt, t, language),
                        timestamp: report.timestamp || report.$createdAt,
                        desc: report.fileName || report.title || 'Medical report analyzed',
                        icon: FileText,
                        type: 'report'
                    });
                });

                // Count reports from this week
                const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
                try {
                    const reportsWeekRes = await databases.listDocuments(
                        REPORT_DB_ID,
                        REPORT_COLLECTION_ID,
                        [
                            Query.equal('userId', user.uid),
                            Query.greaterThan('$createdAt', oneWeekAgo),
                            Query.limit(100)
                        ]
                    );
                    reportsWeek = reportsWeekRes.total;
                } catch (e) {
                    console.log("Failed to fetch weekly reports (index may be missing)", e);
                    // Fallback: derive weekly count from the real per-day buckets
                    reportsWeek = bucketByDay(reportStamps).reduce((a, b) => a + b, 0);
                }

            } catch (error: any) {
                console.error("Failed to fetch reports", error);
            }

            // Real per-day trends from fetched timestamps (no random data)
            const chatTrend = bucketByDay(chatStamps);
            const reportTrend = bucketByDay(reportStamps);

            // Set stats
            setStats({
                chats: { value: chatsTotal, delta: chatsWeek, trend: chatTrend },
                reports: { value: reportsTotal, delta: reportsWeek, trend: reportTrend },
                hospitals: { value: 0, delta: 0, trend: [0, 0, 0, 0, 0, 0, 0] }
            });

            // Sort activities by newest first (using timestamp)
            activities.sort(
                (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
            );
            setRecentActivity(activities.slice(0, 10));
            setActivityLoading(false);
        };

        fetchData();

    }, [user, loading, router, t]);

    // Skeleton loading state
    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 dark:bg-[var(--md-sys-color-night-950)] transition-colors duration-500">
                <Sidebar />
                <main id="main-content" className="lg:pl-64 min-h-screen bg-grid-pattern">
                    <header className="px-4 sm:px-6 lg:px-8 py-5 glass-panel sticky top-0 z-20 border-b-0 border-b border-border/50">
                        <div className="max-w-6xl mx-auto flex justify-between items-center">
                            <div className="space-y-2">
                                <div className="h-6 w-48 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                <div className="h-4 w-24 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                            </div>
                        </div>
                    </header>
                    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-6xl mx-auto">
                        <SkeletonDashboard />
                    </div>
                </main>
            </div>
        );
    }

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

    const statDefs: { key: StatKey; label: string; icon: any; gradient: string; color: string; href: string }[] = [
        { key: 'chats', label: t('dashboard.stats.chats'), icon: MessageSquare, gradient: '', color: 'var(--lab-viz-2)', href: '/chat' },
        { key: 'reports', label: t('dashboard.stats.reports'), icon: FileText, gradient: '', color: 'var(--lab-viz-3)', href: '/reports' },
        { key: 'hospitals', label: t('dashboard.stats.hospitals'), icon: MapPin, gradient: '', color: 'var(--lab-viz-1)', href: '/hospitals' },
    ];
    const FeaturedActionIcon = quickActions[0].icon;
    const activeDef = statDefs.find((s) => s.key === selectedStat)!;
    const activeStat = stats[selectedStat];
    const activeDelta = weeklyDelta(activeStat.delta, activeStat.value);
    const dayLabels = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(Date.now() - (6 - i) * 86400000);
        return formatDate(d, language, { weekday: 'narrow' });
    });

    const handleActivityNavigate = (item: RecentActivityItem) => {
        router.push(item.type === 'chat' ? '/chat' : '/reports');
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[var(--md-sys-color-night-950)] transition-colors duration-500">
            <Sidebar />

            <main id="main-content" className="lg:pl-64 min-h-screen bg-grid-pattern">
                {/* Header */}
                <header className="px-4 sm:px-6 lg:px-8 py-5 glass-panel sticky top-0 z-20 border-b-0 border-b border-border/50">
                    <div className="max-w-6xl mx-auto flex justify-between items-center">
                        <div>
                            <Breadcrumb items={[{ label: 'Dashboard' }]} />
                            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                {greeting}
                            </h1>
                            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">{user?.displayName || 'User'}</p>
                        </div>
                        <div className="flex items-center gap-4">

                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center text-white font-bold shadow-lg shadow-teal-500/25 hover:shadow-teal-500/40 transition-all duration-300 hover:scale-105 cursor-pointer">
                                <a href="/profile">
                                    {user?.displayName?.charAt(0) || 'U'}
                                </a>
                            </div>
                        </div>
                    </div>
                </header>

                <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-6xl mx-auto space-y-8">
                    {/* Overview: asymmetric list + detail (replaces 3-col equal cards) */}
                    <section aria-label="Overview">
                        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
                            {/* Stat list (master) */}
                            <div
                                className="lg:col-span-2 glass-card p-3 rounded-2xl"
                                role="tablist"
                                aria-label="Statistics"
                            >
                                {statDefs.map((def) => {
                                    const s = stats[def.key];
                                    const d = weeklyDelta(s.delta, s.value);
                                    const selected = selectedStat === def.key;
                                    return (
                                        <button
                                            key={def.key}
                                            role="tab"
                                            aria-selected={selected}
                                            onClick={() => setSelectedStat(def.key)}
                                            className={`w-full flex items-center gap-4 p-4 rounded-xl text-left transition-all duration-300 border ${selected
                                                ? 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10'
                                                : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
                                                }`}
                                        >
                                            <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${def.gradient} flex items-center justify-center text-white shadow-md flex-shrink-0`}>
                                                <def.icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{def.label}</p>
                                                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{s.value}</p>
                                            </div>
                                            <span className="flex items-center gap-1 text-xs font-medium text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-100 dark:border-teal-500/20 flex-shrink-0">
                                                <TrendingUp className="w-3 h-3" />
                                                +{d.week}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Stat detail */}
                            <div
                                className="lg:col-span-3 glass-card p-6 rounded-2xl"
                                role="tabpanel"
                                aria-label={`${activeDef.label} detail`}
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                                    <div>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">{activeDef.label}</p>
                                        <p className="text-4xl font-bold text-slate-900 dark:text-white tabular-nums">{activeStat.value}</p>
                                    </div>
                                    <div className="flex items-center gap-1 text-xs font-medium text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-100 dark:border-teal-500/20">
                                        <TrendingUp className="w-3 h-3" />
                                        +{activeDelta.week} {t('dashboard.stats.this_week')}
                                        {activeStat.value > 0 && (
                                            <span className="opacity-75">({activeDelta.pctOfTotal}%)</span>
                                        )}
                                    </div>
                                </div>
                                <p className="text-xs text-slate-400 mb-3">Daily activity, last 7 days (from your history)</p>
                                <Sparkline data={activeStat.trend} color={activeDef.color} height={72} />
                                <div className="flex justify-between text-[11px] text-slate-400 mt-1 tabular-nums" aria-hidden="true">
                                    {dayLabels.map((d, i) => (
                                        <span key={i}>{d}</span>
                                    ))}
                                </div>
                                <button
                                    onClick={() => router.push(activeDef.href)}
                                    className="mt-4 flex items-center gap-1 text-sm font-semibold text-teal-600 dark:text-teal-400 hover:gap-2 transition-all duration-300"
                                >
                                    {t('dashboard.quick_actions.get_started')}
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Quick Actions: asymmetric featured + compact pair */}
                    <div>
                        <div className="flex items-center gap-2 mb-5">
                            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center">
                                <Sparkles className="w-3.5 h-3.5 text-white" />
                            </div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('dashboard.quick_actions.title')}</h2>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            {/* Featured action */}
                            <button
                                onClick={() => router.push(quickActions[0].href)}
                                className={`group glass-card p-6 text-left transition-all duration-300 ${quickActions[0].glowClass} flex items-center gap-5`}
                            >
                                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-electric-blue flex items-center justify-center text-white shadow-lg group-hover:scale-110 group-hover:rotate-3 transition-all duration-500 flex-shrink-0">
                                    <FeaturedActionIcon className="w-7 h-7" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-bold text-slate-900 dark:text-white text-lg group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">{quickActions[0].title}</h3>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-2">{quickActions[0].description}</p>
                                    <div className="flex items-center gap-1 text-sm font-semibold text-teal-600 dark:text-teal-400 group-hover:gap-2 transition-all duration-300">
                                        {t('dashboard.quick_actions.get_started')}
                                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                                    </div>
                                </div>
                            </button>
                            {/* Compact pair */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                {quickActions.slice(1).map((action, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => router.push(action.href)}
                                        className={`group glass-card p-5 text-left transition-all duration-300 ${action.glowClass}`}
                                    >
                                        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-600 to-electric-blue flex items-center justify-center text-white mb-4 shadow-lg group-hover:scale-110 transition-all duration-500">
                                            <action.icon className="w-5 h-5" />
                                        </div>
                                        <h3 className="font-bold text-slate-900 dark:text-white mb-1 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">{action.title}</h3>
                                        <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">{action.description}</p>
                                        <div className="flex items-center gap-1 text-sm font-semibold text-teal-600 dark:text-teal-400 group-hover:gap-2 transition-all duration-300">
                                            {t('dashboard.quick_actions.get_started')}
                                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Recent Activity (virtualized) */}
                    <div className="glass-card p-6">
                        <div className="flex justify-between items-center mb-6">
                            <div className="flex items-center gap-2">
                                <Clock className="w-5 h-5 text-slate-400" />
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('dashboard.recent_activity.title')}</h2>
                            </div>
                        </div>

                        {activityLoading ? (
                            <div className="space-y-2">
                                {[...Array(3)].map((_, idx) => (
                                    <div key={idx} className="flex items-center gap-4 p-4 rounded-xl">
                                        <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-white/10 animate-shimmer" />
                                        <div className="flex-1 space-y-2">
                                            <div className="h-4 w-32 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                            <div className="h-3 w-48 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                        </div>
                                        <div className="h-3 w-16 bg-slate-200 dark:bg-white/10 rounded animate-shimmer" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <VirtualActivityList items={recentActivity} onNavigate={handleActivityNavigate} />
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
