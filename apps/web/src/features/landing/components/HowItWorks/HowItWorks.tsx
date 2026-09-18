'use client';

/* features/landing/components/HowItWorks/HowItWorks.tsx — numbered steps. */

import type { LandingStep } from '@/features/landing/model';
import './HowItWorks.css';

export default function HowItWorks({ steps }: { steps: LandingStep[] }) {
  return (
    <section id="how-it-works" className="lab-section" aria-labelledby="lab-how-title">
      <div className="lab-section__inner">
        <h2 id="lab-how-title" className="lab-section__title">Three steps to clarity</h2>
        <ol className="steps">
          {steps.map((item) => (
            <li key={item.step} className="step">
              <span className="step__index" aria-hidden="true">{item.step}</span>
              <h3 className="step__title">{item.title}</h3>
              <p className="step__desc">{item.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
