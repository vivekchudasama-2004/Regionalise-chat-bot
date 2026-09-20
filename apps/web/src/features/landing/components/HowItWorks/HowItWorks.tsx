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
            className="howitworks__fig-svg howitworks__fig-svg--h"
            viewBox="0 0 640 220"
            role="img"
            aria-hidden="true"
            focusable="false"
          >
            <g className="howitworks__fig-wire">
              <line x1="152" y1="110" x2="278" y2="110" />
              <line x1="362" y1="110" x2="488" y2="110" />
              <path d="M278 110 l-12 -6 v12 z" />
              <path d="M488 110 l-12 -6 v12 z" />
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
          {/* Vertical variant for small screens: the horizontal wire shrinks
            labels to ~6px at 320px wide. Same nodes, top-down flow. */}
          <svg
            className="howitworks__fig-svg howitworks__fig-svg--v"
            viewBox="0 0 220 600"
            role="img"
            aria-hidden="true"
            focusable="false"
          >
            <g className="howitworks__fig-wire">
              <line x1="110" y1="122" x2="110" y2="236" />
              <line x1="110" y1="322" x2="110" y2="436" />
              <path d="M110 236 l-6 -12 h12 z" />
              <path d="M110 436 l-6 -12 h12 z" />
            </g>
            <g className="howitworks__fig-nodes">
              <circle cx="110" cy="80" r="40" />
              <circle cx="110" cy="280" r="40" />
              <circle cx="110" cy="480" r="40" />
            </g>
            <g className="howitworks__fig-labels">
              <text x="110" y="76">Ask</text>
              <text x="110" y="276">Analyze</text>
              <text x="110" y="476">Act</text>
              <text x="110" y="94" className="howitworks__fig-sub">01</text>
              <text x="110" y="294" className="howitworks__fig-sub">02</text>
              <text x="110" y="494" className="howitworks__fig-sub">03</text>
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
