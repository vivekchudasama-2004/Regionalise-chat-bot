'use client';

/* features/landing/components/SiteFooter/SiteFooter.tsx — lab mega footer (v2).
 * WHY (mega-footer pattern): dense IA columns on the night band — Product,
 * Resources, Company, Legal — all links real (existing routes only). No fake
 * destinations, no dead ends. Medical disclaimer line required. */

import Link from 'next/link';
import { Activity } from 'lucide-react';
import './SiteFooter.css';

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Chat', href: '/chat' },
      { label: 'Reports', href: '/reports' },
      { label: 'Hospitals', href: '/hospitals' },
      { label: 'Outbreaks', href: '/outbreaks' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'How it works', href: '#how-it-works' },
      { label: 'Releases', href: '#releases' },
      { label: 'Sign in', href: '/login' },
      { label: 'Get started', href: '/signup' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'Profile', href: '/profile' },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="sitefooter" aria-label="Footer">
      <div className="sitefooter__inner">
        <p className="sitefooter__giant" aria-hidden="true">
          Know your
          <br />
          health<span className="sitefooter__giant-dot">.</span>
        </p>
      </div>
      <div className="sitefooter__inner sitefooter__inner--cols">
        <div className="sitefooter__brand">
          <span className="sitefooter__mark" aria-hidden="true">
            <Activity className="sitefooter__mark-icon" />
          </span>
          <span className="sitefooter__wordmark">Health&nbsp;AI</span>
          <p className="sitefooter__disclaimer">
            AI guidance for information only — not a substitute for professional
            medical advice.
          </p>
        </div>
        <nav className="sitefooter__cols" aria-label="Footer sections">
          {COLUMNS.map((col) => (
            <div key={col.title} className="sitefooter__col">
              <h2 className="sitefooter__col-title">{col.title}</h2>
              <ul className="sitefooter__col-list">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="sitefooter__col-link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="sitefooter__base">
        <p>© {new Date().getFullYear()} Health AI Assistant</p>
        <Link href="/privacy" className="sitefooter__status">
          <span className="sitefooter__status-dot" aria-hidden="true" />
          Consent &amp; export live
        </Link>
        <p className="sitefooter__base-links">
          <Link href="/privacy">Privacy</Link>
          <span aria-hidden="true"> · </span>
          <Link href="/terms">Terms</Link>
        </p>
      </div>
    </footer>
  );
}
