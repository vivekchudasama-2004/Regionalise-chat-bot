'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
    Shield,
    Menu,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/auth/model/auth-context';
import { useLanguage } from '@/components/chat/model/language-context';
import type { TranslationKey } from '@/shared/lib/i18n/translations';

interface NavItem {
    id: string;
    labelKey: TranslationKey;
    /** Short label for the 375px bottom bar (no i18n key — kept tiny on purpose). */
    shortLabel: string;
    href: string;
    icon: LucideIcon;
    adminOnly?: boolean;
}

/**
 * Canonical IA (DS-02). These are the ONLY app destinations in navigation.
 * Removed paths redirect to canonical ones and must NOT be re-added here:
 *   /regional-chat -> /chat, /data-chat -> /chat,
 *   /activity -> /dashboard, /settings -> /profile
 */
export const NAV_ITEMS: NavItem[] = [
    { id: 'dashboard', labelKey: 'nav.dashboard', shortLabel: 'Home', href: '/dashboard', icon: LayoutDashboard },
    { id: 'chat', labelKey: 'nav.ai_chat', shortLabel: 'Chat', href: '/chat', icon: MessageSquare },
    { id: 'reports', labelKey: 'nav.analysis', shortLabel: 'Reports', href: '/reports', icon: FileText },
    { id: 'hospitals', labelKey: 'nav.find_care', shortLabel: 'Care', href: '/hospitals', icon: MapPin },
    { id: 'outbreaks', labelKey: 'nav.outbreaks', shortLabel: 'Outbreaks', href: '/outbreaks', icon: Activity },
    { id: 'admin', labelKey: 'nav.admin_console', shortLabel: 'Admin', href: '/admin', icon: Shield, adminOnly: true },
];

/** Bottom-bar subset for 375px viewports: max 5 items, admin excluded. */
export const BOTTOM_NAV_IDS = ['dashboard', 'chat', 'reports', 'hospitals', 'outbreaks'] as const;

export function isActivePath(pathname: string | null, href: string): boolean {
    if (!pathname) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
}

const ACTIVE_LINK =
    'bg-teal-500/15 dark:bg-teal-400/15 text-teal-700 dark:text-white font-semibold shadow-sm ring-1 ring-teal-500/25';
const IDLE_LINK =
    'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5';
const FOCUS_RING =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500';

/**
 * Arrow-key roving focus for a list of links/buttons.
 * Vertical lists: Up/Down. Bottom bar: Left/Right. Home/End both.
 */
function useRovingFocus(axis: 'vertical' | 'horizontal') {
    return useCallback(
        (e: React.KeyboardEvent<HTMLElement>) => {
            const nextKey = axis === 'vertical' ? 'ArrowDown' : 'ArrowRight';
            const prevKey = axis === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
            if (![nextKey, prevKey, 'Home', 'End'].includes(e.key)) return;
            const container = e.currentTarget;
            const items = Array.from(
                container.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
            ).filter((el) => el.offsetParent !== null);
            if (items.length === 0) return;
            const current = document.activeElement as HTMLElement | null;
            const idx = items.indexOf(current ?? items[0]);
            e.preventDefault();
            if (e.key === 'Home') items[0].focus();
            else if (e.key === 'End') items[items.length - 1].focus();
            else if (e.key === nextKey) items[(idx + 1) % items.length].focus();
            else items[(idx - 1 + items.length) % items.length].focus();
        },
        [axis],
    );
}

export default function Sidebar() {
    const pathname = usePathname();
    const { logout, isAdmin } = useAuth();
    const { t } = useLanguage();
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const menuButtonRef = useRef<HTMLButtonElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const onKeyVertical = useRovingFocus('vertical');
    const onKeyHorizontal = useRovingFocus('horizontal');

    const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
    const bottomNavItems = BOTTOM_NAV_IDS.map(
        (id) => visibleItems.find((item) => item.id === id)!,
    ).filter(Boolean);

    const closeMobile = useCallback(() => setIsMobileOpen(false), []);

    const handleLogout = async () => {
        try {
            await logout();
        } catch (error) {
            console.error('Error signing out:', error);
        }
    };

    // Escape closes the drawer; focus the close button on open and
    // return focus to the menu button on close.
    useEffect(() => {
        if (!isMobileOpen) return;
        closeButtonRef.current?.focus();
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsMobileOpen(false);
                menuButtonRef.current?.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = '';
        };
    }, [isMobileOpen]);

    const renderDrawerLink = (item: NavItem, onNavigate: () => void) => {
        const isActive = isActivePath(pathname, item.href);
        return (
            <li key={item.href}>
                <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 px-4 min-h-[48px] py-2.5 rounded-full transition-all duration-200 group ${FOCUS_RING} ${
                        isActive ? ACTIVE_LINK : IDLE_LINK
                    }`}
                >
                    <item.icon
                        aria-hidden="true"
                        className={`w-5 h-5 shrink-0 transition-colors ${
                            isActive
                                ? 'text-teal-600 dark:text-teal-300'
                                : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                        }`}
                    />
                    <span className="truncate">{t(item.labelKey)}</span>
                </Link>
            </li>
        );
    };

    const profileActive = isActivePath(pathname, '/profile');

    const drawerBody = (onNavigate: () => void) => (
        <div className="flex flex-col h-full min-h-0">
            {/* New Chat Action */}
            <div className="px-4 py-4">
                <Link
                    href="/chat"
                    onClick={onNavigate}
                    className={`flex items-center justify-center gap-2 w-full min-h-[48px] py-3 bg-gradient-to-r from-teal-500 to-electric-blue text-white rounded-full font-semibold hover:shadow-lg hover:shadow-teal-500/25 transition-all active:scale-95 ${FOCUS_RING}`}
                >
                    <Plus aria-hidden="true" className="w-4 h-4" />
                    {t('nav.new_chat')}
                </Link>
            </div>

            {/* Navigation */}
            <nav aria-label="Primary" className="flex-1 min-h-0 px-4 overflow-y-auto">
                <div
                    aria-hidden="true"
                    className="text-xs font-medium text-slate-400 dark:text-slate-500 normal-case tracking-normal px-4 mb-2"
                >
                    {t('nav.platform')}
                </div>
                <ul onKeyDown={onKeyVertical} className="space-y-1">
                    {visibleItems.map((item) => renderDrawerLink(item, onNavigate))}
                </ul>
            </nav>

            {/* Footer: single Profile & Settings destination (DS-02: /settings merges into /profile) */}
            <div className="p-4 border-t border-slate-200 dark:border-white/5">
                <ul onKeyDown={onKeyVertical} className="space-y-1">
                    <li>
                        <Link
                            href="/profile"
                            onClick={onNavigate}
                            aria-current={profileActive ? 'page' : undefined}
                            className={`flex items-center gap-3 px-4 min-h-[48px] py-2.5 rounded-full transition-all duration-200 ${FOCUS_RING} ${
                                profileActive ? ACTIVE_LINK : IDLE_LINK
                            }`}
                        >
                            <Settings aria-hidden="true" className="w-5 h-5 shrink-0 text-slate-400" />
                            <span className="truncate">{t('nav.settings')}</span>
                        </Link>
                    </li>
                    <li>
                        <button
                            onClick={() => {
                                void handleLogout();
                                onNavigate();
                            }}
                            className={`w-full flex items-center gap-3 px-4 min-h-[48px] py-2.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-200 ${FOCUS_RING}`}
                        >
                            <LogOut aria-hidden="true" className="w-5 h-5 shrink-0" />
                            {t('nav.sign_out')}
                        </button>
                    </li>
                </ul>
            </div>
        </div>
    );

    return (
        <>
            {/* Skip link: first tab stop, jumps to the page's <main id="main-content"> */}
            <a
                href="#main-content"
                className={`sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:min-h-[48px] focus:inline-flex focus:items-center focus:px-4 focus:rounded-full focus:bg-teal-600 focus:text-white focus:font-semibold ${FOCUS_RING}`}
            >
                Skip to main content
            </a>

            {/* Mobile top header */}
            <header className="fixed top-0 left-0 right-0 h-16 bg-white/95 dark:bg-[var(--md-sys-color-night-950)]/95 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 z-40 lg:hidden flex items-center justify-between px-4">
                <Link
                    href="/dashboard"
                    className={`flex items-center gap-2 min-h-[48px] rounded-xl ${FOCUS_RING}`}
                >
                    <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
                        <Activity aria-hidden="true" className="w-5 h-5" />
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white">{t('nav.health_ai')}</span>
                </Link>
                <button
                    ref={menuButtonRef}
                    onClick={() => setIsMobileOpen(true)}
                    aria-expanded={isMobileOpen}
                    aria-controls="app-nav-drawer"
                    aria-label="Open navigation menu"
                    className={`p-2 min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors ${FOCUS_RING}`}
                >
                    <Menu aria-hidden="true" className="w-6 h-6 text-slate-600 dark:text-slate-300" />
                </button>
            </header>

            {/* Mobile overlay */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
                    onClick={closeMobile}
                    aria-hidden="true"
                />
            )}

            {/* Mobile modal drawer (M3), unified w-64 */}
            <aside
                id="app-nav-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Primary navigation"
                className={`fixed top-0 left-0 h-dvh w-64 bg-slate-50/95 dark:bg-[var(--md-sys-color-night-950)]/95 backdrop-blur-xl border-r border-slate-200 dark:border-white/5 z-50 flex flex-col transition-transform duration-300 lg:hidden ${
                    isMobileOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="p-4 flex items-center justify-between border-b border-slate-200 dark:border-white/5">
                    <Link
                        href="/dashboard"
                        className={`flex items-center gap-2 min-h-[48px] rounded-xl ${FOCUS_RING}`}
                        onClick={closeMobile}
                    >
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white">
                            <Activity aria-hidden="true" className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white">{t('nav.health_ai')}</span>
                    </Link>
                    <button
                        ref={closeButtonRef}
                        onClick={closeMobile}
                        aria-label="Close navigation menu"
                        className={`p-2 min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors ${FOCUS_RING}`}
                    >
                        <X aria-hidden="true" className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                    </button>
                </div>
                <div className="flex-1 min-h-0">{drawerBody(closeMobile)}</div>
            </aside>

            {/* Desktop permanent drawer (M3 navigation drawer), unified w-64 */}
            <aside
                aria-label="Primary navigation"
                className="fixed top-0 left-0 h-dvh w-64 bg-slate-50/95 dark:bg-[var(--md-sys-color-night-950)]/95 backdrop-blur-xl border-r border-slate-200 dark:border-white/5 z-50 flex-col hidden lg:flex transition-colors duration-300"
            >
                <div className="px-6 pt-6 pb-2">
                    <Link
                        href="/dashboard"
                        className={`flex items-center gap-3 min-h-[48px] rounded-xl group ${FOCUS_RING}`}
                    >
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-electric-blue rounded-lg flex items-center justify-center text-white shadow-lg shadow-teal-500/20 transition-all group-hover:scale-105">
                            <Activity aria-hidden="true" className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white text-lg tracking-tight">
                            {t('nav.health_ai')}
                        </span>
                    </Link>
                </div>
                <div className="flex-1 min-h-0">{drawerBody(() => {})}</div>
            </aside>

            {/* Mobile bottom navigation: 5 canonical destinations, 48px touch targets */}
            <nav
                aria-label="Primary"
                className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 dark:bg-[var(--md-sys-color-night-950)]/95 backdrop-blur-xl border-t border-slate-200 dark:border-white/5 px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
            >
                <ul onKeyDown={onKeyHorizontal} className="flex items-stretch justify-around">
                    {bottomNavItems.map((item) => {
                        const isActive = isActivePath(pathname, item.href);
                        return (
                            <li key={item.href} className="flex-1 min-w-0">
                                <Link
                                    href={item.href}
                                    aria-current={isActive ? 'page' : undefined}
                                    aria-label={t(item.labelKey)}
                                    className={`flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-[48px] w-full px-1 py-1.5 rounded-xl transition-all ${FOCUS_RING} ${
                                        isActive
                                            ? 'text-teal-700 dark:text-teal-300 font-semibold'
                                            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                    }`}
                                >
                                    <span
                                        className={`inline-flex items-center justify-center w-14 h-7 rounded-full transition-colors ${
                                            isActive ? 'bg-teal-500/15 dark:bg-teal-400/15' : ''
                                        }`}
                                    >
                                        <item.icon aria-hidden="true" className="w-5 h-5" />
                                    </span>
                                    <span className="text-[10px] font-medium truncate max-w-full">
                                        {item.shortLabel}
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            {/* Spacers: mobile header + bottom nav (desktop drawers need no spacer; pages offset via lg:pl-64) */}
            <div aria-hidden="true" className="h-16 lg:hidden" />
            <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] lg:hidden" />
        </>
    );
}
