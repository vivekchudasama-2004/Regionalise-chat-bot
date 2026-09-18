'use client';

/*
 * Shared UI primitives — flat cards, hairline borders, sentence-case headings.
 * Reference for the surface treatment: Google AI Labs pages (quiet canvas,
 * single accent, mono readings). No gradients, no glass, no eyebrow tracking.
 * Motion: none here — animation budget is open/confirm/expand only, owned
 * by dialogs. All styling lives in primitives.css; this file is structure.
 */

import type { CSSProperties, ReactNode } from 'react';
import './primitives.css';

export function Button({
  children,
  href,
  variant = 'primary',
  className = '',
  onClick,
  type,
}: {
  children: ReactNode;
  href?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
}) {
  const styles = `btn btn--${variant}${className ? ` ${className}` : ''}`;
  if (href) {
    return (
      <a href={href} className={styles} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <button type={type ?? 'button'} className={styles} onClick={onClick}>
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div style={style} className={`card${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}

export function SectionHeading({
  kicker,
  title,
  lede,
}: {
  kicker: string;
  title: string;
  lede?: string;
}) {
  return (
    <div>
      {/* Sentence case, no letterspacing — eyebrow tracking was the audit HIT. */}
      <p className="section-kicker">{kicker}</p>
      <h2 className="section-title">{title}</h2>
      {lede ? <p className="section-lede">{lede}</p> : null}
    </div>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      {/* Static mono reading — count-up animation exceeds the motion budget. */}
      <dd className="stat__value">{value}</dd>
      <dt className="stat__label">{label}</dt>
    </div>
  );
}
