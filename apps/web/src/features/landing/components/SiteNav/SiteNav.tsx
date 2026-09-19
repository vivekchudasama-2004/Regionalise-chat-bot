'use client';

/* features/landing/components/SiteNav/SiteNav.tsx — lab nav (v4).
 * WHY: decluttered prime-grade bar — brand | numbered segments | toggle +
 * sign-in + CTA. Anchor links moved to the footer (10 items in one row
 * wrapped and dimmed everything). Mobile (<1100px): hamburger toggle opens
 * a panel with segments + sign-in + CTA (Escape closes, aria-expanded).
 * No fake destinations; every link is real. */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Menu, X } from 'lucide-react';
import ThemeToggle from '@/components/navigation/ThemeToggle';
import './SiteNav.css';

const SEGMENTS = [
  { href: '/chat', label: 'Chat', index: '01' },
  { href: '/reports', label: 'Reports', index: '02' },
  { href: '/hospitals', label: 'Hospitals', index: '03' },
  { href: '/outbreaks', label: 'Outbreaks', index: '04' },
];

export default function SiteNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open ]);

  return (
    <>
      <a href="/privacy" className="siteannounce">
        <span className="siteannounce__pulse" aria-hidden="true" />
        <span className="siteannounce__text">
          Consent, export &amp; deletion are live — read the one-page policy
        </span>
        <ArrowUpRight className="siteannounce__arrow" aria-hidden="true" />
      </a>
      <header className="sitenav">
        <div className="sitenav__inner">
          <Link href="/" className="sitenav__brand" aria-label="Health AI home">
            <span className="sitenav__mark" aria-hidden="true">
              <Activity className="sitenav__mark-icon" />
            </span>
            <span className="sitenav__wordmark">Health&nbsp;AI</span>
          </Link>

          <nav className="sitenav__segments" aria-label="Products">
            {SEGMENTS.map((seg) => (
              <Link key={seg.href} href={seg.href} className="sitenav__segment">
                <span className="sitenav__segment-label">{seg.label}</span>
                <span className="sitenav__segment-index" aria-hidden="true">
                  {seg.index}
                </span>
              </Link>
            ))}
          </nav>

          <div className="sitenav__actions">
            <ThemeToggle compact={true} />
            <Link href="/login" className="sitenav__signin">
              Sign&nbsp;in
            </Link>
            <Link href="/signup" className="sitenav__cta">
              <span className="sitenav__cta-full">Start free chat</span>
              <span className="sitenav__cta-short" aria-hidden="true">
                Start chat
              </span>
              <ArrowUpRight className="sitenav__cta-icon" aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="sitenav__menu"
              aria-expanded={open}
              aria-controls="sitenav-panel"
              aria-label={open ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? (
                <X className="sitenav__menu-icon" aria-hidden="true" />
              ) : (
                <Menu className="sitenav__menu-icon" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div
          id="sitenav-panel"
          className={open ? 'sitenav__panel sitenav__panel--open' : 'sitenav__panel'}
          hidden={!open}
        >
          <nav aria-label="Mobile">
            <ul className="sitenav__panel-list">
              {SEGMENTS.map((seg) => (
                <li key={seg.href}>
                  <Link
                    href={seg.href}
                    className="sitenav__panel-link"
                    onClick={() => setOpen(false)}
                  >
                    <span>{seg.label}</span>
                    <span className="sitenav__panel-index" aria-hidden="true">
                      {seg.index}
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/login"
                  className="sitenav__panel-link"
                  onClick={() => setOpen(false)}
                >
                  <span>Sign in</span>
                  <span className="sitenav__panel-index" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            </ul>
            <Link
              href="/signup"
              className="sitenav__panel-cta"
              onClick={() => setOpen(false)}
            >
              Start free chat
              <ArrowUpRight className="sitenav__cta-icon" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>
    </>
  );
}
