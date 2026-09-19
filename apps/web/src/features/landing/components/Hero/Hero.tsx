'use client';

/* features/landing/components/Hero/Hero.tsx — hero (v3 prime-grade).
 * WHY: mono eyebrow pill → oversized display H1 → lede → dual CTA →
 * terminal command line (the prime `$` beat, static + blinking block
 * cursor) → product console (FIG.01) → mono spec strip. Static by design:
 * readings paint immediately, CLS 0; motion is hover/focus/cursor only. */

import { ArrowRight, ScanLine } from 'lucide-react';
import { Stat } from '@/components/ui/primitives';
import type { LandingStat } from '@/features/landing/model/model';
import './Hero.css';

export default function Hero({
  stats,
  demo,
}: {
  stats: LandingStat[];
  demo: React.ReactNode;
}) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__inner">
        <p className="hero__eyebrow">
          <span className="hero__eyebrow-dot" aria-hidden="true" />
          Medical AI, decoded
        </p>
        <h1 id="hero-title" className="hero__title">
          Your health,
          <br />
          <span className="hero__title-accent">decoded.</span>
        </h1>
        <p className="hero__lede">
          Ask in your language. Upload a lab report. Find care nearby.
          One workspace, zero jargon.
        </p>
        <div className="hero__actions">
          <a href="/chat" className="hero__cta-primary">
            Start free chat
            <ArrowRight className="hero__cta-icon" aria-hidden="true" />
          </a>
          <a href="/reports" className="hero__cta-secondary">
            <ScanLine className="hero__cta-icon" aria-hidden="true" />
            Analyze a report
          </a>
        </div>
        <p className="hero__terminal" aria-hidden="true">
          <span className="hero__terminal-prompt">$</span>
          <span className="hero__terminal-cmd">ask &ldquo;my HbA1c is 7.2&rdquo;</span>
          <span className="hero__terminal-cursor" />
        </p>
      </div>
      <div className="hero__demo">
        {demo}
        <p className="hero__fig">Fig. 01 — live readout</p>
      </div>
      <dl className="hero__stats">
        {stats.map((stat) => (
          <Stat key={stat.label} value={stat.value} label={stat.label} />
        ))}
      </dl>
    </section>
  );
}
