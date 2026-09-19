'use client';

/* features/landing/components/CtaFooter/CtaFooter.tsx — night-band closing CTA.
 * WHY: the final beat before SiteFooter (which owns all footer links and
 * legal nav, so none render here): mono kicker, display headline, short
 * body, one primary action. Styling lives in CtaFooter.css. */

import { ArrowRight, ArrowUpRight } from 'lucide-react';
import './CtaFooter.css';

export default function CtaFooter() {
  return (
    <section className="ctanight" aria-labelledby="cta-title">
      <div className="ctanight__inner">
        <p className="ctanight__kicker">Get started</p>
        <h2 id="cta-title" className="ctanight__title">
          Know your health tonight, not someday
        </h2>
        <p className="ctanight__body">
          Free to use, private by design, available whenever you need it.
        </p>
        <div className="ctanight__actions">
          <a href="/signup" className="ctanight__button">
            Start free chat
            <ArrowRight className="ctanight__button-icon" aria-hidden="true" />
          </a>
          <a href="/chat" className="ctanight__button-ghost">
            Try the chat
            <ArrowUpRight className="ctanight__button-icon" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
