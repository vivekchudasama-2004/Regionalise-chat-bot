/* features/landing/services/landing-content.ts — landing copy, single source.
 * WHY per project-standards §9: endpoints, storage keys, validation patterns
 * and user copy are centralised so edits touch one file. The composer and
 * every section import from here; no copy lives in a component. */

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
} from 'lucide-react';

import type {
  LandingStat,
  Capability,
  LandingFeature,
  LandingStep,
} from '@/components/landing/model/model';

export const LANDING_STATS: LandingStat[] = [
  { value: '9', label: 'Languages supported' },
  { value: '3', label: 'Core AI tools' },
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
    title: 'AI Health Chat',
    description: 'Instant, conversational answers to your health questions — in 9 Indian languages.',
  },
  {
    icon: FileSearch,
    title: 'Report Analysis',
    description: 'Upload a lab report or snap a photo — get a clear, human-readable breakdown.',
  },
  {
    icon: MapPin,
    title: 'Find Care',
    description: 'Locate hospitals and specialists near you, filtered by specialty and distance.',
  },
  {
    icon: Shield,
    title: 'Private by Design',
    description: 'Your chats and reports are yours alone — encrypted, owner-only access.',
  },
];

export const LANDING_STEPS: LandingStep[] = [
  { step: '01', title: 'Ask or upload', desc: 'Describe symptoms in your language, or drop in a lab report (PDF or photo).' },
  { step: '02', title: 'AI analyzes', desc: 'Our medical AI parses, explains, and flags what matters — no jargon.' },
  { step: '03', title: 'Act with confidence', desc: 'Get clear next steps and find professional care nearby, fast.' },
];
