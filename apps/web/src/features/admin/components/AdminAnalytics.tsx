'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Users, MessageSquare, Search, FileText, Activity, PieChart as PieChartIcon } from 'lucide-react';
import { formatNumber } from '@/shared/lib/i18n/format';
import { useChartPalette } from '@/shared/lib/charts/palette';
import ChartSkeleton from './ChartSkeleton';
import type { DashboardStats, DetailedUserRow, NameValueRow } from '../model/dashboard-types';

const UserGrowthArea = dynamic(
    () => import('@/features/admin/components/AdminCharts').then((m) => ({ default: m.UserGrowthArea })),
    { ssr: false, loading: () => <ChartSkeleton height="h-[350px]" label="Loading chart..." /> }
);
const FeatureDistributionPie = dynamic(
    () => import('@/features/admin/components/AdminCharts').then((m) => ({ default: m.FeatureDistributionPie })),
    { ssr: false, loading: () => <ChartSkeleton height="h-[300px]" label="Loading chart..." /> }
);
const KeywordBars = dynamic(
    () => import('@/features/admin/components/AdminCharts').then((m) => ({ default: m.KeywordBars })),
    { ssr: false, loading: () => <ChartSkeleton height="h-[300px]" label="Loading chart..." /> }
);

const COLORS = ['var(--md-sys-chart-1)', 'var(--md-sys-chart-2)', 'var(--md-sys-chart-3)', 'var(--md-sys-chart-4)', 'var(--md-sys-chart-5)'];

interface Props {
    stats: DashboardStats;
    userGrowth: NameValueRow[];
    featureUsage: NameValueRow[];
    keywordStats: NameValueRow[];
    detailedUsers: DetailedUserRow[];
    language: string;
    onViewUsers: () => void;
}

export default function AdminAnalytics({ stats, userGrowth, featureUsage, keywordStats, detailedUsers, language, onViewUsers }: Props) {
    const chartPalette = useChartPalette();
    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="flat-card p-6 rounded-2xl border border-white/5 relative overflow-hidden group">
                    <p className="text-sm text-neutral-400 font-medium">Total Users</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{formatNumber(stats.totalUsers, language)}</p>
                </div>
                <div className="flat-card p-6 rounded-2xl border border-white/5 relative overflow-hidden group">
                    <p className="text-sm text-neutral-400 font-medium">Total Chats</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{formatNumber(stats.totalChats, language)}</p>
                    <div className="mt-2 flex items-center text-xs text-blue-400 bg-blue-500/10 w-fit px-2 py-1 rounded-lg">
                        <Activity className="w-3 h-3 mr-1" />
                        <span>Active Now</span>
                    </div>
                </div>
                <div className="flat-card p-6 rounded-2xl border border-white/5 relative overflow-hidden group">
                    <p className="text-sm text-neutral-400 font-medium">Total Searches</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">
                        {featureUsage.find((f) => f.name === 'Hospital Search')?.value || 0}
                    </p>
                </div>
                <div className="flat-card p-6 rounded-2xl border border-white/5 relative overflow-hidden group">
                    <p className="text-sm text-neutral-400 font-medium">Reports Analyzed</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-2">{formatNumber(stats.totalReports, language)}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="flat-card p-6 rounded-2xl border border-white/5 lg:col-span-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                        <Activity className="w-5 h-5 text-indigo-400" />
                        Platform Growth (Last 7 Days)
                    </h3>
                    <div className="h-[350px]" style={{ minHeight: 350 }}>
                        <Suspense fallback={<ChartSkeleton height="h-[350px]" label="Loading chart..." />}>
                            <UserGrowthArea data={userGrowth} gradientId="colorGrowth" stroke={chartPalette.ramp[2]} />
                        </Suspense>
                    </div>
                </div>

                <div className="flat-card p-6 rounded-2xl border border-white/5">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                        <PieChartIcon className="w-5 h-5 text-pink-400" />
                        Feature Distribution
                    </h3>
                    <p className="text-xs text-neutral-500 mb-6">Usage breakdown by category</p>
                    <div className="h-[300px]" style={{ minHeight: 300 }}>
                        <Suspense fallback={<ChartSkeleton height="h-[300px]" label="Loading chart..." />}>
                            <FeatureDistributionPie data={featureUsage} colors={COLORS} />
                        </Suspense>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="flat-card p-6 rounded-2xl border border-white/5">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                        <Search className="w-5 h-5 text-teal-400" />
                        Top Search Keywords
                    </h3>
                    <div className="h-[300px]" style={{ minHeight: 300 }}>
                        <Suspense fallback={<ChartSkeleton height="h-[300px]" label="Loading chart..." />}>
                            <KeywordBars data={keywordStats} />
                        </Suspense>
                    </div>
                </div>

                <div className="flat-card p-6 rounded-2xl border border-white/5 flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Users className="w-5 h-5 text-blue-400" />
                            Top Active Users
                        </h3>
                        <button onClick={onViewUsers} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                            View All
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 max-h-[300px]">
                        <div className="space-y-3">
                            {detailedUsers.slice(0, 5).map((u, i) => (
                                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-[var(--md-sys-color-secondary-container)] flex items-center justify-center text-xs font-bold">
                                            {u.name?.[0] || 'U'}
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{u.name}</p>
                                            <p className="text-[10px] text-neutral-500">{u.email}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="flex items-center gap-1 justify-end text-emerald-400 text-xs font-bold">
                                            <Activity className="w-3 h-3" />
                                            {u.chats + u.reports * 5 + u.searches}
                                        </div>
                                        <p className="text-[10px] text-neutral-600">Score</p>
                                    </div>
                                </div>
                            ))}
                            {detailedUsers.length === 0 && (
                                <div className="text-center text-neutral-500 text-sm py-4">No data available</div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Keep icon imports referenced for tree-shaking audits */}
            <span className="hidden" aria-hidden="true">
                <MessageSquare className="w-4 h-4" />
                <FileText className="w-4 h-4" />
            </span>
        </div>
    );
}

