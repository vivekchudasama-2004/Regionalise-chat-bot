'use client';

/* features/landing/components/HowItWorks/HowItWorks.tsx — three ruled steps.
 * WHY: big mono numerals carry the sequence; step copy comes from props,
 * header owns the shared mono kicker + display headline pattern. Styling
 * lives in HowItWorks.css; this file is structure only. */

import type { LandingStep } from '@/features/landing/model/model';
import './HowItWorks.css';

export default function HowItWorks({ steps }: { steps: LandingStep[] }) {
  return (
    <section id="how-it-works" className="howitworks" aria-labelledby="hero-how-title">
      <div className="howitworks__inner">
        <p className="howitworks__kicker">How it works</p>
        <h2 id="hero-how-title" className="howitworks__title">
          Three steps to clarity
        </h2>
        <figure className="howitworks__fig" aria-label="Flow diagram: ask, analyze, act">
          <svg
            className="howitworks__fig-svg"
            viewBox="0 0 640 220"
            role="img"
            aria-hidden="true"
            focusable="false"
          >
            <g className="howitworks__fig-wire">
              <line x1="150" y1="110" x2="272" y2="110" />
              <line x1="368" y1="110" x2="490" y2="110" />
              <path d="M272 110 l-12 -6 v12 z" />
              <path d="M490 110 l-12 -6 v12 z" />
            </g>
            <g className="howitworks__fig-nodes">
              <circle cx="110" cy="110" r="40" />
              <circle cx="320" cy="110" r="40" />
              <circle cx="530" cy="110" r="40" />
            </g>
            <g className="howitworks__fig-labels">
              <text x="110" y="106">Ask</text>
              <text x="320" y="106">Analyze</text>
              <text x="530" y="106">Act</text>
              <text x="110" y="124" className="howitworks__fig-sub">01</text>
              <text x="320" y="124" className="howitworks__fig-sub">02</text>
              <text x="530" y="124" className="howitworks__fig-sub">03</text>
            </g>
          </svg>
          <figcaption className="howitworks__fig-cap">Fig. 02 — ask, analyze, act</figcaption>
        </figure>
        <ol className="steps">
          {steps.map((item) => (
            <li key={item.step} className="step">
              <span className="step__index" aria-hidden="true">
                {item.step}
              </span>
              <h3 className="step__title">{item.title}</h3>
              <p className="step__desc">{item.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
