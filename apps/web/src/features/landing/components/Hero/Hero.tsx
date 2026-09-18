'use client';

/* features/landing/components/Hero/Hero.tsx — hero section structure.
 * WHY: styling lives in Hero.css; this file owns copy, links and labels.
 * Readings are static text — count-up animation exceeds the motion budget
 * (open/confirm/expand only). */

import { ArrowRight } from 'lucide-react';
import { Button, Stat } from '@/shared/components/primitives';
import type { LandingStat } from '@/features/landing/model';
import './Hero.css';

export default function Hero({
  stats,
  orbital,
}: {
  stats: LandingStat[];
  orbital: React.ReactNode;
}) {
  return (
    <section className="hero" aria-labelledby="lab-hero-title">
      <div className="hero__grid">
        <div>
          <p className="hero__eyebrow">
            <span className="hero__dot" aria-hidden="true" />
            Your medical AI copilot
          </p>
          <h1 id="lab-hero-title" className="hero__title">
            Your personal
            <br />
            health assistant
          </h1>
          <p className="hero__lede">
            Ask health questions in your language, decode lab reports instantly, and find care
            nearby.
          </p>
          <div className="hero__actions">
            <Button href="/chat" variant="primary">
              Start chatting
              <ArrowRight className="icon" aria-hidden="true" />
            </Button>
            <Button href="/reports" variant="secondary">
              Analyze a report
            </Button>
          </div>
          <dl className="hero__stats">
            {stats.map((stat) => (
              <Stat key={stat.label} value={stat.value} label={stat.label} />
            ))}
          </dl>
        </div>
        {orbital}
      </div>
    </section>
  );
}
