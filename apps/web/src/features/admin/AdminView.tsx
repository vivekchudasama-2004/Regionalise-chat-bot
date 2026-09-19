'use client';

/**
 * AdminView — thin shell (~180 lines, was 836).
 * Data lives in model/useAdminDashboard; tabs live in components/*.
 * Charts stay code-split (AdminCharts) with CLS-safe skeletons.
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/model/auth-context';
import { useLanguage } from '@/features/chat/model/language-context';
import {
    Users, LayoutDashboard, FileText, LogOut, Menu, Shield,
    ChevronRight, BarChart3, Activity,
} from 'lucide-react';
import UserTable from '@/features/admin/components/UserTable';
import ConfirmDialog from '@/features/admin/components/ConfirmDialog';
import { useAdminDashboard } from './model/useAdminDashboard';
import AdminOverview from './components/AdminOverview';
import AdminAnalytics from './components/AdminAnalytics';
import AdminDocuments from './components/AdminDocuments';
import AdminActivity from './components/AdminActivity';
import './admin-console.css';

export default function AdminDashboard() {
    const { user, loading, logout, isAdmin } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();
    const dash = useAdminDashboard();

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                dash.setSidebarOpen(false);
                dash.setPendingDelete(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [dash]);

    useEffect(() => {
        if (!loading) {
            if (!user || !isAdmin) router.push('/dashboard');
            else dash.fetchDashboardData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, loading, isAdmin, router]);

    useEffect(() => {
        if (dash.activeTab === 'documents') dash.fetchDocuments();
    }, [dash]);

    if (loading || !user || !isAdmin) return null;

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[var(--md-sys-color-night-950)] font-sans text-slate-900 dark:text-white flex transition-colors selection:bg-teal-500/30">
            {dash.sidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
                    onClick={() => dash.setSidebarOpen(false)}
                    aria-hidden="true"
                />
            )}
            <aside
                aria-label="Admin navigation"
                className={`adm-rail fixed inset-y-0 left-0 z-50 w-64 border-r transform transition-transform duration-300 ease-in-out ${dash.sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0`}
            >
                <div className="h-full flex flex-col">
                    <div className="adm-rail__brand p-6 flex items-center gap-3 border-b">
                        <div className="adm-rail__mark w-10 h-10 rounded-xl flex items-center justify-center shadow-lg">
                            <Shield className="w-6 h-6" aria-hidden="true" />
                        </div>
                        <div>
                            <h1 className="adm-rail__title text-lg font-bold tracking-tight">{t('admin.title')}</h1>
                            <p className="adm-rail__sub text-xs normal-case tracking-normal">{t('admin.subtitle')}</p>
                        </div>
                    </div>

                    <nav className="flex-1 p-4 space-y-1">
                        {([
                            { id: 'overview', icon: LayoutDashboard, label: t('admin.sidebar.overview') },
                            { id: 'users', icon: Users, label: t('admin.sidebar.users') },
                            { id: 'analytics', icon: BarChart3, label: t('admin.sidebar.analytics') },
                            { id: 'documents', icon: FileText, label: t('admin.sidebar.documents') },
                            { id: 'activity', icon: Activity, label: 'System Activity' },
                        ] as const).map((item) => (
                            <button
                                key={item.id}
                                onClick={() => { dash.setActiveTab(item.id); dash.setSidebarOpen(false); }}
                                className={`adm-tab w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all duration-200 ${dash.activeTab === item.id ? 'adm-tab--active' : ''}`}
                                aria-current={dash.activeTab === item.id ? 'page' : undefined}
                            >
                                <item.icon className="w-5 h-5" aria-hidden="true" />
                                {item.label}
                                {dash.activeTab === item.id && <ChevronRight className="w-4 h-4 ml-auto" aria-hidden="true" />}
                            </button>
                        ))}
                    </nav>

                    <div className="adm-foot p-4 border-t">
                        <button
                            onClick={() => logout()}
                            className="adm-out w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-colors"
                        >
                            <LogOut className="w-5 h-5" aria-hidden="true" />
                            {t('admin.sidebar.signout')}
                        </button>
                    </div>
                </div>
            </aside>

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                <div className="absolute inset-0 bg-grid-pattern -z-10" />

                <header className="bg-white/80 dark:bg-[var(--md-sys-color-night-900)]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 h-20 flex items-center justify-between px-4 sm:px-6 lg:px-8 z-10 sticky top-0">
                    <div className="flex items-center gap-4 min-w-0">
                        <button
                            className="lg:hidden p-2 min-h-[48px] min-w-[48px] inline-flex items-center justify-center text-neutral-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-colors"
                            onClick={() => dash.setSidebarOpen(!dash.sidebarOpen)}
                            aria-expanded={dash.sidebarOpen}
                            aria-label="Open admin navigation"
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                            {dash.activeTab.charAt(0).toUpperCase() + dash.activeTab.slice(1)}
                        </h2>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 text-emerald-400 rounded-full text-xs font-medium border border-emerald-500/20" role="status">
                            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                            {t('admin.header.system_operational')}
                        </div>
                        <div className="h-8 w-px bg-white/10" />
                        <div className="flex items-center gap-3">
                            <div className="text-right hidden sm:block">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('admin.header.admin_user')}</p>
                                <p className="text-xs text-neutral-500">{t('admin.header.super_admin')}</p>
                            </div>
                            <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-blue-500 rounded-full flex items-center justify-center text-white font-bold shadow-lg shadow-teal-500/20">
                                A
                            </div>
                        </div>
                    </div>
                </header>

                <main className="min-w-0 flex-1 overflow-y-auto overflow-x-clip px-4 sm:px-6 lg:px-8 py-6 lg:py-8 custom-scrollbar">
                    {dash.activeTab === 'overview' && (
                        <AdminOverview
                            stats={dash.stats}
                            activityLog={dash.activityLog}
                            userGrowth={dash.userGrowth}
                            insights={dash.insights}
                            loading={dash.dashboardLoading}
                            language={language}
                            t={t}
                            onViewAllActivity={() => dash.setActiveTab('activity')}
                        />
                    )}
                    {dash.activeTab === 'users' && (
                        <div className="space-y-6 animate-fade-in-up"><UserTable /></div>
                    )}
                    {dash.activeTab === 'analytics' && (
                        <AdminAnalytics
                            stats={dash.stats}
                            userGrowth={dash.userGrowth}
                            featureUsage={dash.featureUsage}
                            keywordStats={dash.keywordStats}
                            detailedUsers={dash.detailedUsers}
                            language={language}
                            onViewUsers={() => dash.setActiveTab('users')}
                        />
                    )}
                    {dash.activeTab === 'documents' && (
                        <AdminDocuments
                            documents={dash.documents}
                            uploading={dash.uploading}
                            uploadStatus={dash.uploadStatus}
                            onUpload={(e) => { void dash.handleFileUpload(e); }}
                            onDelete={(name) => dash.setPendingDelete(name)}
                            t={t}
                        />
                    )}
                    {dash.activeTab === 'activity' && (
                        <AdminActivity activityLog={dash.activityLog} loading={dash.dashboardLoading} language={language} />
                    )}
                </main>
            </div>

            <ConfirmDialog
                open={dash.pendingDelete !== null}
                title="Delete file?"
                message={dash.pendingDelete ? `Permanently delete "${dash.pendingDelete}"? This cannot be undone.` : ''}
                confirmLabel="Delete"
                onConfirm={() => { void dash.confirmDelete(); }}
                onCancel={() => { if (!dash.deleting) dash.setPendingDelete(null); }}
                busy={dash.deleting}
            />
        </div>
    );
}
