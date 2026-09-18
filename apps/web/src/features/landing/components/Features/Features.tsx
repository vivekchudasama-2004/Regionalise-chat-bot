'use client';

/* features/landing/components/Features/Features.tsx — flat lab cards.
 * WHY: styling in Features.css; this owns structure + copy wiring. */

import { Card } from '@/shared/components/primitives';
import type { LandingFeature } from '@/features/landing/model';
import './Features.css';

export default function Features({ items }: { items: LandingFeature[] }) {
  return (
    <section id="features" className="lab-section lab-section--tinted" aria-labelledby="lab-feat-title">
      <div className="lab-section__inner">
        <h2 id="lab-feat-title" className="lab-section__title">
          Everything you need for better health
        </h2>
        <p className="lab-section__lede">
          Comprehensive tools to help you understand and manage your health journey.
        </p>
        <div className="features__grid">
          {items.map((feature) => (
            <Card key={feature.title} className="feature-card">
              <span className="feature-card__icon">
                <feature.icon className="lab-icon" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3 className="feature-card__title">{feature.title}</h3>
              <p className="feature-card__desc">{feature.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
