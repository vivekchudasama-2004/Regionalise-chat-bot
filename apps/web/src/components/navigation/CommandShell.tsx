'use client';

/* components/navigation/CommandShell.tsx — Lumora-style command-center shell for app pages.
 * WHY: every app page shared the same light drawer + top header; the redesign
 * gives them one dark console identity: fixed night sidebar (brand, ember
 * New-Chat CTA, sectioned nav, profile/logout footer), a topbar (⌘K search,
 * date chip, share, theme toggle, avatar), and a dotted-paper content well.
 * Mobile (<1024px): compact top bar + slide-in drawer + 5-item bottom nav.
 * The sidebar/topbar chrome is INTENTIONALLY always-dark (fixed night ramp +
 * invariant on-night tokens) so it can never hit the flip-token invisible-text
 * bug; only the content well follows the app theme. */

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  FileText,
  MapPin,
  Plus,
  Search,
  Settings,
  Share2,
  Shield,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/model/auth-context';
import { useLanguage } from '@/features/chat/model/language-context';
import type { TranslationKey } from '@/shared/lib/i18n/translations';
import ThemeToggle from '@/components/navigation/ThemeToggle';
import './command-shell.css';

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', shortLabel: 'Home', href: '/dashboard', icon: LayoutDashboard },
  { id: 'chat', labelKey: 'nav.ai_chat', shortLabel: 'Chat', href: '/chat', icon: MessageSquare },
  { id: 'reports', labelKey: 'nav.analysis', shortLabel: 'Reports', href: '/reports', icon: FileText },
  { id: 'hospitals', labelKey: 'nav.find_care', shortLabel: 'Care', href: '/hospitals', icon: MapPin },
  { id: 'outbreaks', labelKey: 'nav.outbreaks', shortLabel: 'Outbreaks', href: '/outbreaks', icon: Activity },
  { id: 'admin', labelKey: 'nav.admin_console', shortLabel: 'Admin', href: '/admin', icon: Shield, adminOnly: true },
];

const BOTTOM_IDS = ['dashboard', 'chat', 'reports', 'hospitals', 'outbreaks'] as const;

export function isCommandActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export interface CommandShellProps {
  /** Active nav href, e.g. '/dashboard'. */
  active: string;
  /** Page title rendered in the header block (unused in bleed mode). */
  title?: React.ReactNode;
  /** Small mono eyebrow above the title. */
  eyebrow?: string;
  /** Optional sub-line under the title. */
  subtitle?: React.ReactNode;
  /** Header CTA (ember button etc.), right side. */
  actions?: React.ReactNode;
  /** Full-height, paddingless content (chat / hospitals map). */
  bleed?: boolean;
  children: React.ReactNode;
}

export default function CommandShell({
  active,
  title,
  eyebrow,
  subtitle,
  actions,
  bleed = false,
  children,
}: CommandShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, isAdmin } = useAuth();
  const { t, language } = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shared, setShared] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const visible = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);
  const bottomItems = BOTTOM_IDS.map((id) => visible.find((i) => i.id === id)!).filter(Boolean);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    if (!drawerOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        menuRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error('sign out failed', e);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      setTimeout(() => setShared(false), 1600);
    } catch {
      router.push(window.location.href);
    }
  };

  const todayLabel = new Date().toLocaleDateString(language.startsWith('hi') ? 'hi-IN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const initial = (user?.displayName?.charAt(0) || 'U').toUpperCase();

  const navList = (onNavigate: () => void, ctx: 'drawer' | 'rail') => (
    <ul className={ctx === 'drawer' ? 'cmd-nav' : 'cmd-nav cmd-nav--rail'}>
      {visible.map((item) => {
        const isActive = isCommandActive(pathname ?? active, item.href);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              className={isActive ? 'cmd-navlink cmd-navlink--active' : 'cmd-navlink'}
            >
              <Icon className="cmd-navlink__icon" aria-hidden="true" />
              <span className="cmd-navlink__label">{t(item.labelKey)}</span>
              {isActive && <span className="cmd-navlink__pip" aria-hidden="true" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="cmd">
      <a href="#main-content" className="cmd-skip">
        Skip to main content
      </a>

      {/* ============ Desktop / rail sidebar (always-dark console) ============ */}
      <aside className="cmd-rail" aria-label="Primary navigation">
        <Link href="/dashboard" className="cmd-brand" aria-label="Health AI dashboard">
          <span className="cmd-brand__mark" aria-hidden="true">
            <Activity className="cmd-brand__glyph" />
          </span>
          <span className="cmd-brand__word">Health&nbsp;AI</span>
        </Link>

        <Link href="/chat" className="cmd-newchat">
          <Plus className="cmd-newchat__icon" aria-hidden="true" />
          {t('nav.new_chat')}
        </Link>

        <nav className="cmd-rail__nav" aria-label="Primary">
          <p className="cmd-rail__cap">{t('nav.platform')}</p>
          {navList(() => {}, 'rail')}
        </nav>

        <div className="cmd-rail__foot">
          <Link href="/profile" className="cmd-navlink">
            <Settings className="cmd-navlink__icon" aria-hidden="true" />
            <span className="cmd-navlink__label">{t('nav.settings')}</span>
          </Link>
          <button type="button" onClick={() => void handleLogout()} className="cmd-navlink cmd-navlink--danger">
            <LogOut className="cmd-navlink__icon" aria-hidden="true" />
            <span className="cmd-navlink__label">{t('nav.sign_out')}</span>
          </button>
        </div>
      </aside>

      {/* ============ Mobile top bar ============ */}
      <header className="cmd-topbar">
        <button
          ref={menuRef}
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={drawerOpen}
          aria-controls="cmd-drawer"
          aria-label="Open navigation menu"
          className="cmd-iconbtn"
        >
          <Menu className="cmd-iconbtn__glyph" aria-hidden="true" />
        </button>
        <Link href="/dashboard" className="cmd-brand cmd-brand--compact" aria-label="Health AI dashboard">
          <span className="cmd-brand__mark" aria-hidden="true">
            <Activity className="cmd-brand__glyph" />
          </span>
          <span className="cmd-brand__word">Health&nbsp;AI</span>
        </Link>
        <Link href="/profile" className="cmd-avatar" aria-label="Profile">
          {initial}
        </Link>
      </header>

      {/* ============ Mobile drawer ============ */}
      {drawerOpen && <div className="cmd-scrim" onClick={closeDrawer} aria-hidden="true" />}
      <aside
        id="cmd-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Primary navigation"
        className={drawerOpen ? 'cmd-drawer cmd-drawer--open' : 'cmd-drawer'}
      >
        <div className="cmd-drawer__head">
          <span className="cmd-brand__mark" aria-hidden="true">
            <Activity className="cmd-brand__glyph" />
          </span>
          <span className="cmd-brand__word">Health&nbsp;AI</span>
          <button
            ref={closeRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
            className="cmd-iconbtn"
          >
            <X className="cmd-iconbtn__glyph" aria-hidden="true" />
          </button>
        </div>
        <Link href="/chat" onClick={closeDrawer} className="cmd-newchat">
          <Plus className="cmd-newchat__icon" aria-hidden="true" />
          {t('nav.new_chat')}
        </Link>
        <nav className="cmd-drawer__nav" aria-label="Primary">
          {navList(closeDrawer, 'drawer')}
        </nav>
        <div className="cmd-drawer__foot">
          <Link href="/profile" onClick={closeDrawer} className="cmd-navlink">
            <Settings className="cmd-navlink__icon" aria-hidden="true" />
            <span className="cmd-navlink__label">{t('nav.settings')}</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              void handleLogout();
              closeDrawer();
            }}
            className="cmd-navlink cmd-navlink--danger"
          >
            <LogOut className="cmd-navlink__icon" aria-hidden="true" />
            <span className="cmd-navlink__label">{t('nav.sign_out')}</span>
          </button>
        </div>
      </aside>

      {/* ============ Content column ============ */}
      <div className="cmd-main">
        <div className="cmd-pagebar">
          <div className="cmd-search" role="search">
            <Search className="cmd-search__icon" aria-hidden="true" />
            <input
              type="search"
              className="cmd-search__field"
              placeholder="Search chats, reports, care…"
              aria-label="Search"
              onKeyDown={(e) => {
                if (e.key === 'Enter') router.push('/chat');
              }}
            />
            <kbd className="cmd-search__kbd" aria-hidden="true">
              ⌘K
            </kbd>
          </div>
          <div className="cmd-pagebar__meta">
            <span className="cmd-datechip">
              <CalendarDays className="cmd-datechip__icon" aria-hidden="true" />
              {todayLabel}
            </span>
            <button type="button" onClick={() => void handleShare()} className="cmd-share">
              <Share2 className="cmd-share__icon" aria-hidden="true" />
              {shared ? 'Copied!' : 'Share'}
            </button>
            <span className="cmd-toggle">
              <ThemeToggle compact={true} />
            </span>
            <Link href="/profile" className="cmd-avatar cmd-avatar--desktop" aria-label="Profile">
              {initial}
            </Link>
          </div>
        </div>

        <main id="main-content" className={bleed ? 'cmd-bleed' : 'cmd-well'}>
          {!bleed && (
            <div className="cmd-head">
              <div className="cmd-head__titles">
                {eyebrow && <p className="cmd-eyebrow">{eyebrow}</p>}
                <h1 className="cmd-title">{title}</h1>
                {subtitle && <p className="cmd-subtitle">{subtitle}</p>}
              </div>
              {actions && <div className="cmd-head__actions">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* ============ Mobile bottom nav ============ */}
      <nav aria-label="Primary" className="cmd-bottomnav">
        <ul className="cmd-bottomnav__list">
          {bottomItems.map((item) => {
            const isActive = isCommandActive(pathname ?? active, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="cmd-bottomnav__item">
                <Link
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={t(item.labelKey)}
                  className={isActive ? 'cmd-bottomnav__link cmd-bottomnav__link--active' : 'cmd-bottomnav__link'}
                >
                  <span className="cmd-bottomnav__pill">
                    <Icon className="cmd-bottomnav__icon" aria-hidden="true" />
                  </span>
                  <span className="cmd-bottomnav__label">{item.shortLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div aria-hidden="true" className="cmd-spacer" />
    </div>
  );
}
