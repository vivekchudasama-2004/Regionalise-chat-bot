'use client';

/* features/landing/components/CtaFooter/CtaFooter.tsx — closing CTA + footer.
 * WHY: one component for the two closing blocks keeps the composer one screen. */

import { ArrowRight } from 'lucide-react';
import './CtaFooter.css';

export default function CtaFooter() {
  return (
    <>
      <section className="cta" aria-labelledby="cta-title">
        <div className="cta__inner">
          <h2 id="cta-title" className="cta__title">
            Ready to take control of your health?
          </h2>
          <p className="cta__lede">
            Free to use, private by design, available whenever you need it.
          </p>
          <a href="/signup" className="cta__button">
            Get started free
            <ArrowRight className="lab-icon" aria-hidden="true" />
          </a>
          <p className="cta__note">No credit card · Your data stays yours</p>
        </div>
      </section>

      <footer className="footer">
        <div className="footer__inner">
          <p className="footer__disclaimer">
            AI guidance for information only — not a substitute for professional medical advice.
          </p>
          <p className="footer__copyright">
            © {new Date().getFullYear()} Health AI Assistant
          </p>
        </div>
      </footer>
    </>
  );
}
