'use client';

import Link from 'next/link';
import { ArrowRight, Activity, FileText, MapPin, Shield, Clock, Heart, Sparkles, Zap, Globe, ChevronRight } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { Spotlight } from '@/components/ui/Spotlight';
import { Meteors } from '@/components/ui/Meteors';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background antialiased bg-grid-black/[0.02] dark:bg-grid-white/[0.02] relative overflow-hidden">
      {/* Navigation */}
      <nav className="fixed w-full z-50 top-6 px-6">
        <div className="max-w-3xl mx-auto">
          <div className="glass-card dark:glass-card-dark rounded-full px-6 py-3 flex justify-between items-center relative overflow-hidden transition-all duration-300 hover:shadow-lg">
            <div className="absolute inset-0 w-full h-full bg-white/60 dark:bg-black/40 -z-10" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-slate-900 dark:bg-white rounded-full flex items-center justify-center text-white dark:text-black shadow-md">
                <Activity className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">Health AI</span>
            </div>

            <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600 dark:text-zinc-400">
              <Link href="#features" className="hover:text-blue-600 dark:hover:text-white transition-colors">Features</Link>
              <Link href="#how-it-works" className="hover:text-blue-600 dark:hover:text-white transition-colors">How it works</Link>
              <Link href="/hospitals" className="hover:text-blue-600 dark:hover:text-white transition-colors">Find Care</Link>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Link
                href="/login"
                className="px-5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-black text-xs font-bold hover:bg-slate-800 dark:hover:bg-neutral-200 transition-colors shadow-md"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="h-[40rem] w-full flex md:items-center md:justify-center bg-white dark:bg-black/[0.96] antialiased bg-grid-black/[0.02] dark:bg-grid-white/[0.02] relative overflow-hidden pt-32 pb-16">
        <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="white" />

        <div className="p-4 max-w-7xl mx-auto relative z-10 w-full pt-20 md:pt-0">
          <div className="flex justify-center mb-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-900/50 px-3 py-1 text-sm text-neutral-400 backdrop-blur-xl">
              <span className="flex h-2 w-2 rounded-full bg-blue-500"></span>
              <span className="text-xs font-medium">New: Lab Report Analysis</span>
              <Sparkles className="w-3 h-3 text-yellow-500" />
            </div>
          </div>

          <h1 className="text-6xl md:text-8xl font-bold text-center bg-clip-text text-transparent bg-gradient-to-b from-slate-900 to-slate-600 dark:from-white dark:to-neutral-400 bg-opacity-50 tracking-tight leading-[1.1] pb-6 max-w-5xl mx-auto drop-shadow-sm">
            Your Personal AI <br />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-500 dark:from-blue-300 dark:via-indigo-300 dark:to-teal-300">Health Assistant</span>
          </h1>

          <p className="mt-6 font-normal text-base text-neutral-600 dark:text-neutral-300 max-w-lg text-center mx-auto leading-relaxed">
            Instant answers to your health questions, detailed report analysis, and hospital location services enabled by advanced AI.
          </p>

          <div className="mt-10 flex flex-col md:flex-row items-center justify-center gap-4">
            <Link
              href="/chat"
              className="px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-700 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-semibold transition-all shadow-xl shadow-blue-500/20 hover:shadow-blue-500/30 hover:scale-105 active:scale-95"
            >
              Start Chatting
            </Link>
            <Link href="/reports" className="group px-8 py-4 rounded-full border border-slate-200 dark:border-white/20 bg-white/50 dark:bg-white/5 text-slate-700 dark:text-white text-sm font-medium hover:bg-white/80 dark:hover:bg-white/10 transition-all flex items-center gap-2 backdrop-blur-sm">
              <div className="w-4 h-4 rounded-full border border-slate-400 dark:border-white/50 flex items-center justify-center">
                <div className="w-1.5 h-1.5 bg-slate-600 dark:bg-white rounded-full" />
              </div>
              Analyze Report
            </Link>
          </div>
        </div>
      </div>

      {/* Bento Grid Section */}
      <section id="features" className="py-24 relative">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[20rem]">

            {/* Large Card - Cosmic Visualization */}
            <div className="md:col-span-2 row-span-1 glass-card dark:glass-card-dark rounded-3xl p-8 relative overflow-hidden group hover:shadow-2xl transition-shadow duration-500">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 via-teal-500/10 to-emerald-500/10 opacity-50 group-hover:opacity-100 transition-opacity duration-500" />
              <div className="absolute inset-0">
                <Meteors number={10} />
              </div>

              <div className="relative z-10 h-full flex flex-col justify-end">
                <div className="bg-white/90 dark:bg-black/50 backdrop-blur-md rounded-full px-4 py-1.5 text-xs font-semibold text-slate-900 dark:text-white w-fit mb-4 border border-slate-200 dark:border-white/10 shadow-sm">AI Diagnostic</div>
                <h3 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">Smart Symptom Analysis</h3>
                <p className="text-slate-600 dark:text-neutral-400 leading-relaxed max-w-md">Advanced medical AI that understands your symptoms with clinical precision and provides instant guidance.</p>
              </div>
            </div>

            {/* Light Card - Contrast Accent */}
            <div className="md:col-span-1 row-span-1 bg-white rounded-3xl p-8 relative overflow-hidden group shadow-[0_0_50px_-12px_rgba(255,255,255,0.5)]">
              <div className="h-full flex flex-col justify-between">
                <div>
                  <h3 className="text-5xl font-bold text-black tracking-tighter">24/7</h3>
                  <p className="text-neutral-600 mt-2 font-medium">Always Available</p>
                  <div className="mt-4 inline-flex items-center gap-2 px-2 py-1 bg-teal-50 text-teal-600 rounded text-xs font-semibold">
                    <Activity className="w-3 h-3" />
                    Instant Response
                  </div>
                </div>

                <div className="mt-auto pt-8">
                  <div className="flex -space-x-3">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="w-8 h-8 rounded-full bg-neutral-200 border-2 border-white" />
                    ))}
                    <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center text-[10px] border-2 border-white font-bold max-w-fit px-1">10k+</div>
                  </div>
                  <p className="text-xs text-neutral-500 mt-2">Queries Solved</p>
                </div>
              </div>
            </div>

            {/* Report Card */}
            <div className="md:col-span-1 row-span-1 glass-card-dark rounded-3xl p-6 relative overflow-hidden">
              <div className="absolute inset-0 bg-neutral-900/50" />
              <div className="relative z-10 font-mono text-xs text-neutral-400 leading-relaxed">
                <div className="flex justify-between items-center mb-4 border-b border-white/10 pb-2">
                  <span>report_analysis.json</span>
                  <span className="text-green-500">Normal</span>
                </div>
                <div className="space-y-1">
                  <div><span className="text-purple-400">"hemoglobin"</span>: {'{'}</div>
                  <div className="pl-4"><span className="text-neutral-500">"value":</span> <span className="text-green-400">14.2</span>,</div>
                  <div className="pl-4"><span className="text-neutral-500">"unit":</span> <span className="text-blue-400">"g/dL"</span>,</div>
                  <div className="pl-4"><span className="text-neutral-500">"status":</span> <span className="text-green-400">"Optimal"</span></div>
                  <div>{'}'},</div>
                  <div><span className="text-purple-400">"glucose"</span>: {'{'}</div>
                  <div className="pl-4"><span className="text-neutral-500">"value":</span> <span className="text-green-400">92</span>,</div>
                  <div className="pl-4"><span className="text-neutral-500">"status":</span> <span className="text-green-400">"Normal"</span></div>
                  <div>{'}'}</div>
                </div>
              </div>
              <div className="absolute bottom-0 left-0 w-full h-20 bg-gradient-to-t from-black to-transparent" />
            </div>

            {/* Feature List Card */}
            <div className="md:col-span-1 row-span-1 glass-card-dark rounded-3xl p-8 flex flex-col justify-center">
              <h3 className="text-xl font-bold text-white mb-2">Comprehensive Care</h3>
              <p className="text-neutral-400 mb-6 text-sm">Everything you need to manage your health journey.</p>

              <div className="space-y-4">
                {[
                  { label: 'Symptom Checker', color: 'bg-blue-500' },
                  { label: 'Lab Report Analyzer', color: 'bg-purple-500' },
                  { label: 'Hospital Finder', color: 'bg-teal-500' }
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className={`w-1.5 h-1.5 rounded-full ${item.color} shadow-[0_0_8px_rgba(255,255,255,0.5)]`} />
                    <span className="text-sm text-neutral-300 font-medium">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Graph Card */}
            <div className="md:col-span-1 row-span-1 glass-card-dark rounded-3xl p-6 relative overflow-hidden">
              <h3 className="text-lg font-bold text-white mb-6">Diagnosis Accuracy</h3>
              <div className="flex items-end gap-2 h-32 px-2">
                {[40, 60, 75, 70, 85, 90, 95].map((h, i) => (
                  <div key={i} className="flex-1 bg-teal-500/20 rounded-t-sm hover:bg-teal-500 transition-colors duration-300 relative group" style={{ height: `${h}%` }}>
                    <div className="absolute bottom-0 w-full bg-teal-500/50 h-10 blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                ))}
              </div>
              <div className="mt-4 flex justify-between text-xs text-neutral-500">
                <span>Last 30 days</span>
                <span className="text-teal-400">98.5% Verified</span>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* How it Works Section */}
      <section id="how-it-works" className="py-24 relative bg-black">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-4xl md:text-5xl font-bold mb-4 text-white tracking-tight">How it works.</h2>
          <p className="text-neutral-400 mb-16 max-w-xl">Three simple steps to understand your health better.</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: '01', title: 'Describe Symptoms', desc: 'Chat with our AI about how you are feeling or upload a medical report.' },
              { step: '02', title: 'Instant Analysis', desc: 'Our advanced algorithms analyze your data to identify potential health issues.' },
              { step: '03', title: 'Get Guidance', desc: 'Receive immediate advice and find nearby hospitals for professional care.' }
            ].map((item, idx) => (
              <div key={idx} className="relative group p-8 rounded-3xl border border-white/5 bg-neutral-900/20 hover:bg-neutral-900/40 transition-colors">
                <div className="absolute top-8 right-8 text-xs font-mono text-neutral-600 border border-neutral-800 px-2 py-1 rounded-full">STEP {item.step}</div>

                {/* Visual Placeholder */}
                <div className="h-40 w-full bg-gradient-to-br from-neutral-800/50 to-neutral-900/50 rounded-xl mb-8 border border-white/5 group-hover:border-white/10 transition-colors relative overflow-hidden">
                  <div className="absolute inset-0 bg-grid-white/[0.05] [mask-image:linear-gradient(to_bottom,white,transparent)]" />
                </div>

                <h3 className="text-xl font-bold text-white mb-3">{item.title}</h3>
                <p className="text-sm text-neutral-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-black pt-20 pb-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center text-black">
              <Activity className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold text-white">Health AI</span>
          </div>
          <div className="text-sm text-neutral-500">
            © 2024 Health AI Assistant. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
