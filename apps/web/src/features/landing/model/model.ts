/* features/landing/model.ts — landing content types (OMS model/ translation).
 * WHY: single source for landing copy shapes; page composer + sections import
 * types from here, never redeclare. No styling, no HTTP, no logic. */

import type { LucideIcon } from 'lucide-react';

export interface LandingStat {
  value: string;
  label: string;
}

export interface Capability {
  icon: LucideIcon;
  title: string;
  desc: string;
}

export interface LandingFeature {
  icon: LucideIcon;
  title: string;
  description: string;
}

export interface LandingStep {
  step: string;
  title: string;
  desc: string;
}

/* UI direction v2 (additive only — existing interfaces untouched). */

export interface LabProduct {
  icon: LucideIcon;
  name: string;
  tagline: string;
  desc: string;
  href: string;
  meta: string;
}

export interface LabRelease {
  date: string;
  tag: string;
  title: string;
  desc: string;
  href: string;
}
