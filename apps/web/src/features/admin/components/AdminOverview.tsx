'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Users, Activity, BarChart3, FileText, Sparkles } from 'lucide-react';
import { formatDate, formatDateTime, formatNumber } from '@/shared/lib/i18n/format';
import { useChartPalette } from '@/shared/lib/charts/palette';
import LazyMarkdown from '@/components/ui/LazyMarkdown';
import ChartSkeleton from './ChartSkeleton';
import type { ActivityItem, DashboardStats, NameValueRow } from '../model/dashboard-types';

const UserGrowthArea = dynamic(
    () => import('@/features/admin/components/AdminCharts').then((m) => ({ default: m.UserGrowthArea })),
    { ssr: false, loading: () => <ChartSkeleton height="h-64" label="Loading chart..." /> }
);

interface Props {
    stats: DashboardStats;
    activityLog: ActivityItem[];
    userGrowth: NameValueRow[];
    insights: { content: string } | null;
    loading: boolean;
    language: string;
    t: (key: any, params?: any) => string;
    onViewAllActivity: () => void;
}

export default function AdminOverview({ stats, activityLog, userGrowth, insights, loading, language, t, onViewAllActivity }: Props) {
    const chartPalette = useChartPalette();
    return (
        <div className="space-y-8 animate-fade-in-up">
            {insights && (
                <div className="p-6 rounded-2xl bg-[var(--md-sys-color-tertiary-container)] border border-[var(--md-sys-color-outline-variant)] relative overflow-hidden">
                    <div className="absolute inset-0 bg-grid-pattern opacity-10" />
                    <div className="flex flex-col md:flex-row gap-6 relative z-10">
                        <div className="flex-shrink-0">
                            <div className="w-12 h-12 rounded-xl bg-[var(--md-sys-color-tertiary)] flex items-center justify-center text-[var(--md-sys-color-on-tertiary)]">
                                <Sparkles className="w-6 h-6" />
                            </div>
                        </div>
                        <div className="flex-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                                AI Daily Briefing
                                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border">Beta</span>
                            </h3>
                            <div className="prose prose-sm max-w-none text-slate-700 dark:text-neutral-300 dark:prose-invert">
                                <LazyMarkdown content={insights.content} />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                    { label: t('admin.overview.stats.total_users'), value: stats.totalUsers, icon: Users, change: 'Total' },
                    { label: 'Active Sessions', value: stats.activeUsers, icon: Activity, change: 'Now' },
                    { label: t('admin.overview.stats.total_chats'), value: stats.totalChats, icon: BarChart3, change: 'All time' },
                    { label: 'Total Reports', value: stats.totalReports, icon: FileText, change: 'Analyzed' },
                ].map((stat, i) => (
                    <div key={i} className="flat-card p-6 hover:bg-white/[0.03] transition-all duration-300 cursor-default">
                        <div className="flex items-center justify-between mb-4">
                            <div className="p-3 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/10 text-teal-400">
                                <stat.icon className="w-6 h-6" />
                            </div>
                            <span className="text-xs font-semibold px-2 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-neutral-400 border">
                                {stat.change}
                            </span>
                        </div>
                        <h3 className="text-3xl font-bold text-slate-900 dark:text-white mb-1">
                            {loading ? '...' : formatNumber(stat.value, language)}
                        </h3>
                        <p className="text-neutral-500 text-sm font-medium">{stat.label}</p>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="flat-card rounded-2xl border border-white/5 overflow-hidden lg:col-span-2">
                    <div className="p-6 border-b border-white/5 flex items-center justify-between">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.overview.activity.title')}</h3>
                        <button onClick={onViewAllActivity} className="text-sm text-indigo-400 font-medium hover:text-indigo-300">
                            {t('admin.overview.activity.view_all')}
                        </button>
                    </div>
                    <div className="divide-y divide-white/5">
                        {loading ? (
                            <div className="p-8 text-center text-neutral-500">Loading activity...</div>
                        ) : activityLog.length === 0 ? (
                            <div className="p-8 text-center text-neutral-500">No recent activity</div>
                        ) : (
                            activityLog.slice(0, 5).map((log) => (
                                <div key={log.id} className="p-5 flex items-center justify-between hover:bg-white/5 transition-colors group">
                                    <div className="flex items-center gap-4">
                                        <div className={`w-2 rounded-full h-2 ${log.type === 'chat' ? 'bg-blue-500' : 'bg-purple-500'}`} />
                                        <div>
                                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{log.action}</p>
                                            <p className="text-xs text-neutral-500">{log.details}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-xs font-medium text-neutral-500 font-mono block">
                                            {formatDateTime(log.timestamp, language, { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                        <span className="text-[10px] text-neutral-600 font-mono block">{formatDate(log.timestamp, language)}</span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="flat-card p-6 rounded-2xl border border-white/5">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                        <Activity className="w-5 h-5 text-emerald-400" />
                        User Trends (7d)
                    </h3>
                    {/* Fixed height reserves layout → zero CLS while recharts lazy-loads */}
                    <div className="h-64" style={{ minHeight: 256 }}>
                        <Suspense fallback={<ChartSkeleton height="h-64" label="Loading chart..." />}>
                            <UserGrowthArea data={userGrowth} gradientId="colorValue" stroke={chartPalette.ramp[2]} />
                        </Suspense>
                    </div>
                </div>
            </div>
        </div>
    );
}

