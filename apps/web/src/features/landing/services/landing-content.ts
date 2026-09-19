/* features/landing/services/landing-content.ts — landing copy, single source.
 * WHY per project-standards §9: endpoints, storage keys, validation patterns
 * and user copy are centralised so edits touch one file. The composer and
 * every section import from here; no copy lives in a component.
 *
 * UI direction v2 (Health AI voice): short, confident, no hype adjectives. Every claim maps to a real route or
 * capability. No invented stats, no testimonials (agency: no fake proof). */

import {
  MessageCircle,
  FileSearch,
  MapPin,
  Shield,
  Globe,
  Mic,
  BarChart3,
  Bell,
  HeartPulse,
  MessagesSquare,
  ScanLine,
  MapPinned,
  Activity,
} from 'lucide-react';

import type {
  LandingStat,
  Capability,
  LandingFeature,
  LandingStep,
  LabProduct,
  LabRelease,
} from '@/features/landing/model/model';

export const LANDING_STATS: LandingStat[] = [
  { value: '9', label: 'Languages supported' },
  { value: '4', label: 'Products, one workspace' },
  { value: '24/7', label: 'Availability' },
];

export const CAPABILITIES: Capability[] = [
  { icon: MessageCircle, title: 'Symptom checker', desc: 'Conversational triage in your language.' },
  { icon: FileSearch, title: 'Lab report OCR', desc: 'PDF or photo to plain-language breakdown.' },
  { icon: MapPin, title: 'Hospital finder', desc: 'Nearby care by specialty and distance.' },
  { icon: Globe, title: '9 languages', desc: 'Hindi, Tamil, Telugu, and six more.' },
  { icon: Mic, title: 'Voice input', desc: 'Speak instead of typing.' },
  { icon: BarChart3, title: 'Data chat and charts', desc: 'Ask questions of health datasets.' },
  { icon: Bell, title: 'Outbreak alerts', desc: 'Regional signals, when they matter.' },
  { icon: HeartPulse, title: 'Regional health RAG', desc: 'Grounded in local guidelines.' },
];

export const LANDING_FEATURES: LandingFeature[] = [
  {
    icon: MessageCircle,
    title: 'Ask anything',
    description: 'Symptoms, medications, reports — answered in plain language, in your language.',
  },
  {
    icon: FileSearch,
    title: 'Decode reports',
    description: 'Upload a lab PDF or photo. Get every marker explained, flagged, and trended.',
  },
  {
    icon: MapPin,
    title: 'Find care',
    description: 'Hospitals and specialists near you, filtered by specialty and distance.',
  },
  {
    icon: Shield,
    title: 'Yours, provably',
    description: 'Consent-gated, exportable, deletable. Read the policy — it is one page.',
  },
];

/* v2: the product shelf (wall-grid pattern). One row per real product. */
export const LAB_PRODUCTS: LabProduct[] = [
  {
    icon: MessagesSquare,
    name: 'Chat',
    tagline: 'The copilot',
    desc: 'Conversational triage, follow-ups, and voice — nine languages, one thread.',
    href: '/chat',
    meta: '9 languages · voice',
  },
  {
    icon: ScanLine,
    name: 'Reports',
    tagline: 'The decoder',
    desc: 'Lab PDFs and photos become structured, explained, exportable results.',
    href: '/reports',
    meta: 'PDF + photo OCR',
  },
  {
    icon: MapPinned,
    name: 'Hospitals',
    tagline: 'The finder',
    desc: 'Nearby facilities by specialty, distance, and real map data.',
    href: '/hospitals',
    meta: 'Maps + specialty filters',
  },
  {
    icon: Activity,
    name: 'Outbreaks',
    tagline: 'The radar',
    desc: 'Regional disease signals, charts, and alerts that matter where you live.',
    href: '/outbreaks',
    meta: 'Charts + alerts',
  },
];

/* v2: release cards. Real shipped items only. */
export const LAB_RELEASES: LabRelease[] = [
  {
    date: 'Sep 2026',
    tag: 'Privacy',
    title: 'Consent, export, and deletion are live',
    desc: 'Versioned consent at signup, one-tap export, full erasure including stored files.',
    href: '/privacy',
  },
  {
    date: 'Sep 2026',
    tag: 'Reports',
    title: 'Lab PDFs become plain language',
    desc: 'Upload or photograph a report — every marker explained and flagged.',
    href: '/reports',
  },
  {
    date: 'Sep 2026',
    tag: 'Data',
    title: 'Outbreak intelligence, regionally grounded',
    desc: 'Charts, heatmaps, and alerts built on local signals and guidelines.',
    href: '/outbreaks',
  },
];

export const LANDING_STEPS: LandingStep[] = [
  { step: '01', title: 'Ask or upload', desc: 'Describe symptoms in your language, or drop in a lab report (PDF or photo).' },
  { step: '02', title: 'AI analyzes', desc: 'Our medical AI parses, explains, and flags what matters — no jargon.' },
  { step: '03', title: 'Act with confidence', desc: 'Get clear next steps and find professional care nearby, fast.' },
];
