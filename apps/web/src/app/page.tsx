'use client';

import Link from 'next/link';
import {
  ArrowRight, Activity, MessageCircle, FileSearch, MapPin, Shield,
  Sparkles, Zap, Globe, Mic, BarChart3, Bell, HeartPulse,
} from 'lucide-react';
import ThemeToggle from '@/components/layout/ThemeToggle';
import { SpotlightCard, Reveal, CountUp, AuroraBackground, Marquee } from '@/components/ui/fx';

const FEATURES = [
  {
    icon: MessageCircle,
    title: 'AI Health Chat',
    description: 'Instant, conversational answers to your health questions — in 9 Indian languages.',
    accent: 'from-teal-500 to-cyan-500',
  },
  {
    icon: FileSearch,
    title: 'Report Analysis',
    description: 'Upload a lab report or snap a photo — get a clear, human-readable breakdown.',
    accent: 'from-blue-500 to-indigo-500',
  },
  {
    icon: MapPin,
    title: 'Find Care',
    description: 'Locate hospitals and specialists near you, filtered by specialty and distance.',
    accent: 'from-violet-500 to-purple-500',
  },
  {
    icon: Shield,
    title: 'Private by Design',
    description: 'Your chats and reports are yours alone — encrypted, owner-only access.',
    accent: 'from-emerald-500 to-teal-500',
  },
];

const CAPABILITIES = [
  { icon: MessageCircle, label: 'Symptom Checker' },
  { icon: FileSearch, label: 'Lab Report OCR' },
  { icon: MapPin, label: 'Hospital Finder' },
  { icon: Globe, label: '9 Languages' },
  { icon: Mic, label: 'Voice Input' },
  { icon: BarChart3, label: 'Data Chat & Charts' },
  { icon: Bell, label: 'Outbreak Alerts' },
  { icon: HeartPulse, label: 'Regional Health RAG' },
];

const STEPS = [
  { step: '01', title: 'Ask or Upload', desc: 'Describe symptoms in your language, or drop in a lab report (PDF or photo).' },
  { step: '02', title: 'AI Analyzes', desc: 'Our medical AI parses, explains, and flags what matters — no jargon.' },
  { step: '03', title: 'Act with Confidence', desc: 'Get clear next steps and find professional care nearby, fast.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] relative overflow-hidden">
      {/* ---------- Hero background: aurora + grid ---------- */}
      <div className="absolute inset-0 -z-10 pointer-events-none">
        <AuroraBackground variant="teal" />
        <div className="absolute inset-0 fx-grid" />
      </div>

      {/* ---------- Nav ---------- */}
      <nav className="fixed top-0 left-0 right-0 z-50">
        <div className="mx-4 mt-4">
          <div className="max-w-7xl mx-auto glass rounded-2xl px-6 py-4 flex items-center justify-between transition-all duration-300 hover:shadow-lg hover:shadow-teal-500/10">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-teal-500/30 group-hover:shadow-teal-500/50 transition-all duration-500 group-hover:scale-110">
                <Activity className="w-5 h-5" />
              </div>
              <span className="font-bold text-xl text-slate-800 dark:text-white tracking-tight">Health AI</span>
            </Link>

            <div className="hidden md:flex items-center gap-10">
              <Link href="#features" className="text-[15px] font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors duration-300">Features</Link>
              <Link href="#how-it-works" className="text-[15px] font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors duration-300">How it works</Link>
            </div>

            <div className="flex items-center gap-4">
              <div className="border-r border-slate-200 dark:border-slate-700 pr-4 mr-2 hidden sm:block">
                <ThemeToggle compact={true} />
              </div>
              <Link href="/login" className="hidden sm:block text-[15px] font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors duration-300 px-2 whitespace-nowrap">
                Sign in
              </Link>
              <Link href="/signup" className="fx-glow-btn btn-primary text-sm py-2.5 px-6 rounded-xl">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* ---------- Hero ---------- */}
      <section className="pt-40 pb-24 px-6 relative">
        <div className="max-w-5xl mx-auto text-center">
          {/* Badge */}
          <Reveal>
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full glass mb-8">
              <span className="relative flex w-2 h-2">
                <span className="fx-pulse-ring absolute inset-0 rounded-full" />
                <span className="relative inline-flex w-2 h-2 rounded-full bg-teal-500" />
              </span>
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Your medical AI copilot</span>
              <Sparkles className="w-4 h-4 text-amber-500" />
            </div>
          </Reveal>

          {/* Headline — GradientText + word-stagger */}
          <Reveal delay={100}>
            <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-[1.08] mb-6">
              <span className="text-slate-900 dark:text-white">Your Personal</span>
              <br />
              <span className="fx-gradient-text fx-shiny">Health Assistant</span>
            </h1>
          </Reveal>

          <Reveal delay={200}>
            <p className="text-lg md:text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
              Ask health questions in your language, decode lab reports instantly,
              and find care nearby — one assistant for your whole health journey.
            </p>
          </Reveal>

          {/* CTAs */}
          <Reveal delay={300}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/chat" className="fx-glow-btn btn-primary px-8 flex items-center gap-2 group rounded-xl">
                Start Chatting
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
              </Link>
              <Link href="/reports" className="btn-secondary flex items-center gap-2 rounded-xl">
                Analyze a Report
              </Link>
            </div>
          </Reveal>

          {/* Honest stats with CountUp */}
          <Reveal delay={450}>
            <div className="mt-16 grid grid-cols-3 max-w-lg mx-auto gap-4">
              {[
                { value: 9, suffix: '', label: 'Languages' },
                { value: 3, suffix: '', label: 'AI Tools' },
                { value: 24, suffix: '/7', label: 'Availability' },
              ].map((stat) => (
                <div key={stat.label} className="glass rounded-2xl px-4 py-5">
                  <p className="text-3xl font-bold fx-gradient-text">
                    <CountUp end={stat.value} suffix={stat.suffix} />
                  </p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wider">{stat.label}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Capability marquee ---------- */}
      <section className="py-8 border-y border-slate-200/60 dark:border-white/5 bg-white/40 dark:bg-white/[0.02]">
        <Marquee duration={26}>
          {CAPABILITIES.map((cap, i) => (
            <div key={`${cap.label}-${i}`} className="flex items-center gap-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <cap.icon className="w-4 h-4 text-teal-500" />
              <span className="text-sm font-medium tracking-wide">{cap.label}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500/30 ml-9" />
            </div>
          ))}
        </Marquee>
      </section>

      {/* ---------- Features (SpotlightCards) ---------- */}
      <section id="features" className="py-28 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <Reveal>
              <p className="text-sm font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-widest mb-3">Features</p>
              <h2 className="text-3xl md:text-5xl font-bold text-slate-900 dark:text-white mb-4">
                Everything you need for{' '}
                <span className="fx-gradient-text">better health</span>
              </h2>
              <p className="text-slate-600 dark:text-slate-400 text-lg max-w-2xl mx-auto">
                Comprehensive tools to help you understand and manage your health journey.
              </p>
            </Reveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURES.map((feature, idx) => (
              <Reveal key={feature.title} delay={idx * 100}>
                <SpotlightCard className="glass-card rounded-2xl p-6 h-full card-hover">
                  <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${feature.accent} flex items-center justify-center text-white mb-5 shadow-lg`}>
                    <feature.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{feature.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[15px]">{feature.description}</p>
                </SpotlightCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how-it-works" className="py-28 px-6 relative">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <Reveal>
              <p className="text-sm font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-widest mb-3">How it works</p>
              <h2 className="text-3xl md:text-5xl font-bold text-slate-900 dark:text-white mb-4">
                Three steps to clarity
              </h2>
            </Reveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div className="hidden md:block absolute top-[4.5rem] left-[20%] right-[20%] h-px bg-gradient-to-r from-transparent via-teal-500/40 to-transparent" />

            {STEPS.map((item, idx) => (
              <Reveal key={item.step} delay={idx * 150}>
                <SpotlightCard className="glass-card rounded-2xl p-8 text-center h-full card-hover">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center mx-auto mb-6 shadow-lg shadow-teal-500/25">
                    <span className="text-white font-bold text-lg">{item.step}</span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">{item.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </SpotlightCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CTA ---------- */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <Reveal>
            <SpotlightCard className="relative glass-card rounded-3xl p-12 md:p-16 text-center overflow-hidden">
              <div className="absolute inset-0 -z-0 opacity-70">
                <AuroraBackground variant="blue" />
              </div>

              <div className="relative z-10">
                <div className="flex justify-center mb-6">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center shadow-xl shadow-teal-500/30 fx-orb">
                    <Zap className="w-7 h-7 text-white" />
                  </div>
                </div>

                <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white mb-4">
                  Ready to take control of your health?
                </h2>
                <p className="text-slate-600 dark:text-slate-400 mb-8 text-lg max-w-xl mx-auto">
                  Free to use, private by design, and available whenever you need it.
                </p>
                <Link href="/signup" className="fx-glow-btn btn-primary px-8 inline-flex items-center gap-2 rounded-xl">
                  Get Started Free
                  <ArrowRight className="w-5 h-5" />
                </Link>
              </div>
            </SpotlightCard>
          </Reveal>
        </div>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="py-12 px-6 border-t border-slate-200/50 dark:border-slate-800/50">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center text-white shadow-md">
              <Activity className="w-4 h-4" />
            </div>
            <span className="font-bold text-slate-800 dark:text-white">Health AI</span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            AI guidance for information only — not a substitute for professional medical advice.
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            © {new Date().getFullYear()} Health AI Assistant
          </p>
        </div>
      </footer>
    </div>
  );
}
