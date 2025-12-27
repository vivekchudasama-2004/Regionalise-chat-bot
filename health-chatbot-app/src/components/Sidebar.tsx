'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    LayoutDashboard,
    MessageSquare,
    FileText,
    MapPin,
    Settings,
    LogOut,
    Activity,
    Plus,
    Shield
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';

import { useLanguage } from '@/contexts/LanguageContext';

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { logout, isAdmin } = useAuth();
    const { t } = useLanguage();

    const handleLogout = async () => {
        try {
            await logout();
        } catch (error) {
            console.error('Error signing out:', error);
        }
    };

    const navItems = [
        { name: t('nav.dashboard'), href: '/dashboard', icon: LayoutDashboard },
        { name: t('nav.outbreaks'), href: '/outbreaks', icon: Activity },
        { name: t('nav.ai_chat'), href: '/chat', icon: MessageSquare },
        { name: t('nav.regional_chat'), href: '/regional-chat', icon: MessageSquare },
        { name: t('nav.analysis'), href: '/reports', icon: FileText },
        { name: t('nav.find_care'), href: '/hospitals', icon: MapPin },
    ];

    if (isAdmin) {
        navItems.push({ name: t('nav.admin_console'), href: '/admin', icon: Shield });
    }

    return (
        <>
            {/* Mobile Overlay */}
            <div className="fixed inset-0 bg-black/80 z-40 lg:hidden hidden" />

            <aside className="fixed top-0 left-0 h-full w-64 bg-slate-50/95 dark:bg-[#080c14]/95 backdrop-blur-xl border-r border-slate-200 dark:border-white/5 z-50 flex flex-col hidden lg:flex transition-colors duration-300">
                {/* Logo */}
                <div className="p-6">
                    <Link href="/dashboard" className="flex items-center gap-3 group">
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white shadow-lg shadow-teal-500/20 transition-all group-hover:scale-105">
                            <Activity className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white text-lg tracking-tight">{t('nav.health_ai')}</span>
                    </Link>
                </div>

                {/* New Chat Action */}
                <div className="px-4 mb-6">
                    <Link
                        href="/chat"
                        className="flex items-center justify-center gap-2 w-full py-3 bg-gradient-to-r from-teal-500 to-electric-blue text-white rounded-xl font-semibold hover:shadow-lg hover:shadow-teal-500/25 transition-all active:scale-95"
                    >
                        <Plus className="w-4 h-4" />
                        {t('nav.new_chat')}
                    </Link>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-4 space-y-2">
                    <div className="text-xs font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider px-4 mb-2">{t('nav.platform')}</div>
                    {navItems.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 group ${isActive
                                    ? 'bg-white dark:bg-white/10 text-teal-600 dark:text-white font-medium border border-slate-100 dark:border-white/5 shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                                    }`}
                            >
                                <item.icon className={`w-5 h-5 transition-colors ${isActive ? 'text-teal-500 dark:text-teal-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'}`} />
                                {item.name}
                            </Link>
                        );
                    })}
                </nav>

                {/* Footer */}
                <div className="p-4 border-t border-slate-200 dark:border-white/5">
                    <Link
                        href="/profile"
                        className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 mb-2 ${pathname === '/profile'
                            ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white font-medium shadow-sm border border-slate-100 dark:border-white/5'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                            }`}
                    >
                        <Settings className="w-5 h-5 text-slate-400" />
                        {t('nav.settings')}
                    </Link>
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-200"
                    >
                        <LogOut className="w-5 h-5" />
                        {t('nav.sign_out')}
                    </button>
                </div>
            </aside>
        </>
    );
}
