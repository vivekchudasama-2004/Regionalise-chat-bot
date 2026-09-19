'use client';

/* features/landing/components/Features/Features.tsx — alternating split rows.
 * WHY: generous editorial rows (icon + title + desc), not a card grid; row
 * copy comes from props, header owns the shared mono kicker + display
 * headline pattern. Styling lives in Features.css; this file is structure. */

import type { LandingFeature } from '@/features/landing/model/model';
import './Features.css';

export default function Features({ items }: { items: LandingFeature[] }) {
  return (
    <section id="features" className="features" aria-labelledby="feat-title">
      <div className="features__inner">
        <p className="features__kicker">Features</p>
        <h2 id="feat-title" className="features__title">
          Everything you need for better health
        </h2>
        <p className="features__lede">
          Comprehensive tools to help you understand and manage your health journey.
        </p>
        <ol className="features__list">
          {items.map((feature, i) => (
            <li key={feature.title} className="feature-row">
              <span className="feature-row__index" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="feature-row__icon">
                <feature.icon className="feature-row__glyph" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="feature-row__body">
                <h3 className="feature-row__title">{feature.title}</h3>
                <p className="feature-row__desc">{feature.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
