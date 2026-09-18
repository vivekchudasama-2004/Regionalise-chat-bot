'use client';

/* features/landing/components/Capabilities/Capabilities.tsx — logic only. */

import { ArrowRight } from 'lucide-react';
import { SectionHeading } from '@/shared/components/primitives';
import type { Capability } from '@/features/landing/model';
import './Capabilities.css';

export default function Capabilities({ items }: { items: Capability[] }) {
  return (
    <section id="capabilities" className="lab-section" aria-labelledby="lab-cap-title">
      <div className="lab-section__inner">
        <SectionHeading
          kicker="Capabilities"
          title="One assistant, eight jobs"
          lede="Every tool lives behind one quiet surface — no new chrome to learn."
        />
        <ol className="lab-rows">
          {items.map((cap, i) => (
            <li key={cap.title} className="lab-row">
              <span className="lab-row__index" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="lab-row__icon">
                <cap.icon className="lab-icon" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="lab-row__body">
                <span className="lab-row__title">{cap.title}</span>
                <span className="lab-row__desc">{cap.desc}</span>
              </span>
              <ArrowRight className="lab-row__arrow" aria-hidden="true" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
