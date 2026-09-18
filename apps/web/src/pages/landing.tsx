'use client';

/*
 * artifact_id: pg01-landing-lab-v2
 * version: 3.0.0
 * UI spec — PG-01 Landing
 * Reference: labs.google / AI Studio / NotebookLM — quiet lab surface,
 * flat cards, hairline borders, sentence-case kickers, mono readings.
 * Type: Geist Sans + Geist Mono only (Inter removed per slop audit).
 * Bold moment budget: ONE orbital health indicator (hero right).
 * Motion: none on landing except the single orbital drift; digit
 * roll removed — static readings paint immediately, CLS 0.
 * States: static page — no fetch, all links static, never a dead end.
 * Tokens only: no hex outside tokens.css (slop audit token-lint fix).
 *
 * STRUCTURE (project-standards feature layout):
 * This file is a THIN COMPOSER. It owns the page shell (nav + ordering) and
 * nothing else. Copy lives in features/landing/services/landing-content.ts,
 * sections live in features/landing/components/<Section>/, types in
 * features/landing/model.ts. Each section is one component + one CSS file.
 */

import Link from 'next/link';
import { Activity } from 'lucide-react';
import ThemeToggle from '@/layout/ThemeToggle';

import Hero from '@/components/landing/components/Hero/Hero';
import Capabilities from '@/components/landing/components/Capabilities/Capabilities';
import Features from '@/components/landing/components/Features/Features';
import HowItWorks from '@/components/landing/components/HowItWorks/HowItWorks';
import CtaFooter from '@/components/landing/components/CtaFooter/CtaFooter';
import OrbitalHealth from '@/components/landing/components/OrbitalHealth/OrbitalHealth';

import {
  LANDING_STATS,
  CAPABILITIES,
  LANDING_FEATURES,
  LANDING_STEPS,
} from '@/components/landing/services/landing-content';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white font-sans text-slate-900 antialiased dark:bg-[var(--md-sys-color-night-950)] dark:text-slate-100">
      {/* Nav: flat bar, hairline */}
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur-md dark:border-white/10 dark:bg-[var(--md-sys-color-night-950)]/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex min-h-[48px] items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--lab-accent)] text-white dark:bg-[var(--lab-accent-strong)] dark:text-[var(--md-sys-color-night-950)]">
              <Activity className="h-4 w-4" />
            </span>
            <span className="text-[17px] font-semibold tracking-tight">Health AI</span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
            <Link href="#capabilities" className="text-[15px] text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
              Capabilities
            </Link>
            <Link href="#features" className="text-[15px] text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
              Features
            </Link>
            <Link href="#how-it-works" className="text-[15px] text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
              How it works
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <ThemeToggle compact={true} />
            <Link
              href="/login"
              className="hidden px-2 text-[15px] font-medium text-slate-600 hover:text-slate-900 sm:block dark:text-slate-400 dark:hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Thin composer: order + props only. */}
      <Hero stats={LANDING_STATS} orbital={<OrbitalHealth />} />
      <Capabilities items={CAPABILITIES} />
      <Features items={LANDING_FEATURES} />
      <HowItWorks steps={LANDING_STEPS} />
      <CtaFooter />
    </div>
  );
}
