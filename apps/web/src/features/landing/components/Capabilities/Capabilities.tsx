'use client';

/* features/landing/components/Capabilities/Capabilities.tsx — lab editorial rows.
 * WHY: numbered rows (not a card grid) per structure verdict; row copy comes
 * from props, header owns the shared mono kicker + display headline pattern.
 * Styling lives in Capabilities.css; this file is structure only. */

import type { Capability } from '@/features/landing/model/model';
import { ArrowRight } from 'lucide-react';
import './Capabilities.css';

export default function Capabilities({ items }: { items: Capability[] }) {
  return (
    <section id="capabilities" className="capabilities" aria-labelledby="cap-title">
      <div className="capabilities__inner">
        <p className="capabilities__kicker">Capabilities</p>
        <h2 id="cap-title" className="capabilities__title">
          One assistant, eight jobs
        </h2>
        <p className="capabilities__lede">
          Every tool lives behind one quiet surface — no new chrome to learn.
        </p>
        <ol className="cap-list">
          {items.map((cap, i) => (
            <li key={cap.title} className="cap-row">
              <span className="cap-row__index" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="cap-row__icon">
                <cap.icon className="cap-row__glyph" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="cap-row__body">
                <span className="cap-row__title">{cap.title}</span>
                <span className="cap-row__desc">{cap.desc}</span>
              </span>
              <ArrowRight className="cap-row__arrow" aria-hidden="true" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
