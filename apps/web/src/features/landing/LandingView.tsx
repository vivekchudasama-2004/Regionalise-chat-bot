'use client';

/*
 * artifact_id: pg01-landing-v3
 * version: 4.0.0
 * UI spec — PG-01 Landing v4 (user-approved direction: editorial lab aesthetic,
 * release rows, product grid, paper/night band rhythm). Static-first: zero
 * page motion, hover/focus states only, CLS 0.
 *
 * STRUCTURE (project-standards feature layout):
 * Thin composer: shell order + props only. Copy in
 * features/landing/services/landing-content.ts, sections in
 * features/landing/components/<Section>/, types in features/landing/model.ts.
 */

import SiteNav from '@/features/landing/components/SiteNav/SiteNav';
import SiteFooter from '@/features/landing/components/SiteFooter/SiteFooter';
import '@/features/landing/landing.css';
import Hero from '@/features/landing/components/Hero/Hero';
import ProductMock from '@/features/landing/components/ProductMock/ProductMock';
import TickerStrip from '@/features/landing/components/TickerStrip/TickerStrip';
import ProductGrid from '@/features/landing/components/ProductGrid/ProductGrid';
import ReleaseNotes from '@/features/landing/components/ReleaseNotes/ReleaseNotes';
import Capabilities from '@/features/landing/components/Capabilities/Capabilities';
import Features from '@/features/landing/components/Features/Features';
import HowItWorks from '@/features/landing/components/HowItWorks/HowItWorks';
import CtaFooter from '@/features/landing/components/CtaFooter/CtaFooter';

import {
  LANDING_STATS,
  LAB_PRODUCTS,
  LAB_RELEASES,
  CAPABILITIES,
  LANDING_FEATURES,
  LANDING_STEPS,
} from '@/features/landing/services/landing-content';

export default function LandingPage() {
  return (
    <div className="health-ai-landing">
      <SiteNav />
      <main>
        <Hero stats={LANDING_STATS} demo={<ProductMock />} />
        <TickerStrip />
        <ProductGrid items={LAB_PRODUCTS} />
        <ReleaseNotes items={LAB_RELEASES} />
        <Capabilities items={CAPABILITIES} />
        <Features items={LANDING_FEATURES} />
        <HowItWorks steps={LANDING_STEPS} />
        <CtaFooter />
      </main>
      <SiteFooter />
    </div>
  );
}
