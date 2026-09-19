'use client';

/* components/ui/CommandKit.tsx — always-dark console UI kit.
 * WHY: the dashboard command center must look identical in both themes
 * (Lumora reference is pure dark). Every surface here uses the FIXED night
 * ramp + invariant on-night tokens — never flip-aware paper/ink — so text
 * is always light-on-dark. Pure SVG/div charts: no chart deps, no theme
 * leaks. All decorative SVGs are aria-hidden; values are real text. */

import type { LucideIcon } from 'lucide-react';
import './command-kit.css';

/* ================= Stat card ================= */

export function StatCard({
  value,
  label,
  sub,
  icon: Icon,
  accent = 'var(--md-sys-chart-2)',
}: {
  value: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  accent?: string;
}) {
  return (
    <article className="ck-stat">
      <div className="ck-stat__top">
        <p className="ck-stat__value">{value}</p>
        <span className="ck-stat__icon" style={{ color: accent }} aria-hidden="true">
          <Icon className="ck-stat__glyph" />
        </span>
      </div>
      <p className="ck-stat__label">{label}</p>
      <p className="ck-stat__sub">{sub}</p>
    </article>
  );
}

/* ================= Panel ================= */

export function CmdPanel({
  title,
  action,
  children,
  className = '',
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`ck-panel ${className}`}>
      <header className="ck-panel__head">
        <h2 className="ck-panel__title">{title}</h2>
        {action && <div className="ck-panel__action">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/* ================= Donut ================= */

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function Donut({
  slices,
  centerTop,
  centerBottom,
  size = 208,
  thickness = 34,
}: {
  slices: DonutSlice[];
  centerTop: string;
  centerBottom: string;
  size?: number;
  thickness?: number;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = size / 2;
  const GAP = total > 0 ? 1.5 : 0;
  // Segment offsets precomputed (no mutation during render).
  const offsets: number[] = [];
  slices.reduce((acc, s) => {
    offsets.push(acc);
    return acc + (s.value / total) * 100;
  }, 0);

  return (
    <div className="ck-donut">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={slices.map((s) => `${s.label} ${Math.round((s.value / total) * 100)} percent`).join(', ')}
      >
        <circle cx={c} cy={c} r={r} fill="none" strokeWidth={thickness} className="ck-donut__track" />
        {slices.map((s, i) => {
          const frac = (s.value / total) * 100;
          return (
            <circle
              key={s.label}
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              pathLength={100}
              strokeDasharray={`${Math.max(frac - GAP, 0.5)} ${100 - Math.max(frac - GAP, 0.5)}`}
              strokeDashoffset={-(offsets[i] ?? 0) + 25}
              strokeLinecap="butt"
              className="ck-donut__seg"
            />
          );
        })}
      </svg>
      <div className="ck-donut__center" aria-hidden="true">
        <p className="ck-donut__bignum">{centerTop}</p>
        <p className="ck-donut__cap">{centerBottom}</p>
      </div>
    </div>
  );
}

export function DonutLegend({ slices }: { slices: DonutSlice[] }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <ul className="ck-legend">
      {slices.map((s) => (
        <li key={s.label} className="ck-legend__row">
          <span className="ck-legend__swatch" style={{ background: s.color }} aria-hidden="true" />
          <span className="ck-legend__label">{s.label}</span>
          <span className="ck-legend__pct">{Math.round((s.value / total) * 100)}%</span>
        </li>
      ))}
    </ul>
  );
}

/* ================= Week bars ================= */

export function WeekBars({
  values,
  labels,
  highlight = 'ember',
}: {
  values: number[];
  labels: string[];
  highlight?: 'ember' | 'max';
}) {
  const max = Math.max(...values, 1);
  const peak = values.indexOf(max);
  return (
    <div className="ck-bars">
      <div className="ck-bars__track" role="img" aria-label={`Daily activity: ${values.join(', ')}`}>
        {values.map((v, i) => {
          const hot = highlight === 'max' ? i === peak && v > 0 : i === peak && v > 0;
          return (
            <div key={i} className="ck-bars__col" title={`${labels[i] ?? ''}: ${v}`}>
              <div
                className={hot ? 'ck-bars__bar ck-bars__bar--hot' : 'ck-bars__bar'}
                style={{ height: `${Math.max((v / max) * 100, v > 0 ? 8 : 3)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="ck-bars__labels" aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </div>
  );
}

/* ================= Health meter ================= */

export interface HealthSegment {
  label: string;
  value: number;
  color: string;
}

export function HealthMeter({
  score,
  segments,
}: {
  score: number;
  segments: HealthSegment[];
}) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div className="ck-health">
      <p className="ck-health__score">
        {score}% <span>Healthy</span>
      </p>
      <div
        className="ck-health__bar"
        role="img"
        aria-label={segments.map((s) => `${s.label} ${Math.round((s.value / total) * 100)} percent`).join(', ')}
      >
        {segments.map((s) => (
          <span
            key={s.label}
            className="ck-health__seg"
            style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
          />
        ))}
      </div>
      <dl className="ck-health__legend">
        {segments.map((s) => (
          <div key={s.label} className="ck-health__legrow">
            <dt>
              <span className="ck-legend__swatch" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </dt>
            <dd>{Math.round((s.value / total) * 100)}%</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ================= Live dots ================= */

export function LiveDots({ levels, rows = 9 }: { levels: number[]; rows?: number }) {
  return (
    <div className="ck-dots" role="img" aria-label="Live activity intensity">
      {levels.map((level, c) => (
        <div key={c} className="ck-dots__col">
          {Array.from({ length: rows }, (_, r) => {
            const lit = r >= rows - Math.round(level * rows);
            return <span key={r} className={lit ? 'ck-dots__dot ck-dots__dot--lit' : 'ck-dots__dot'} />;
          })}
        </div>
      ))}
    </div>
  );
}
