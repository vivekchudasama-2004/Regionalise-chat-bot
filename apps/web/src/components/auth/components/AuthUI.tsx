'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, ArrowRight, Eye, EyeOff, Shield } from 'lucide-react';
import { AuroraBackground } from '@/shared/components/fx';

/* Shared auth shell: same background, same glass-card, dark-aware. */

export function AuthShell({
    children,
    maxWidth = 'max-w-md',
}: {
    children: ReactNode;
    maxWidth?: string;
}) {
    return (
        <div className="min-h-screen bg-gradient-medical bg-grid-pattern flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute inset-0 -z-10 pointer-events-none">
                <AuroraBackground variant="blue" />
                <div className="absolute inset-0 fx-grid" />
            </div>
            <Link
                href="/"
                className="absolute top-6 left-6 flex items-center gap-2 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition-all duration-300 group z-20"
            >
                <ArrowRight className="w-4 h-4 rotate-180 group-hover:-translate-x-1 transition-transform duration-300" />
                <span className="text-sm font-medium">Back to Home</span>
            </Link>
            <div className={`w-full ${maxWidth} relative z-10`}>
                <div className="animate-fade-in-up flex justify-center mb-8">
                    <Link href="/" className="flex items-center gap-3 group">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-teal-500/30 group-hover:shadow-teal-500/50 transition-all duration-500 group-hover:scale-110">
                            <Activity className="w-6 h-6" />
                        </div>
                        <span className="text-2xl font-bold text-slate-800 dark:text-white">Health AI</span>
                    </Link>
                </div>
                <div className="animate-fade-in-up animation-delay-100 glass-card rounded-3xl p-8 md:p-10">
                    {children}
                </div>
                <div className="animate-fade-in-up animation-delay-300 mt-8 flex justify-center items-center gap-6 text-xs text-slate-400">
                    <div className="flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" />
                        <span>HTTPS encrypted</span>
                    </div>
                    <div className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <span>Your data stays private</span>
                    <div className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <span>AI guidance, not diagnosis</span>
                </div>
            </div>
        </div>
    );
}

export function AuthHeader({ title, subtitle }: { title: ReactNode; subtitle: string }) {
    return (
        <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{title}</h1>
            <p className="text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
    );
}

export function AuthError({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <div
            role="alert"
            className="mb-6 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl text-red-600 dark:text-red-400 text-sm animate-shake"
        >
            {message}
        </div>
    );
}

export function AuthSuccess({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <div
            role="status"
            className="mb-6 p-4 bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/20 rounded-xl text-teal-700 dark:text-teal-300 text-sm"
        >
            {message}
        </div>
    );
}

/* Uniform input field with icon, focus scale, label, autocomplete. */

export function AuthField({
    id,
    label,
    icon,
    ...inputProps
}: {
    id: string;
    label: string;
    icon: ReactNode;
    [key: string]: unknown;
}) {
    const [focused, setFocused] = useState(false);
    return (
        <div className="space-y-2">
            <label
                htmlFor={id}
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 ml-1"
            >
                {label}
            </label>
            <div className={`relative transition-all duration-300 ${focused ? 'scale-[1.02]' : ''}`}>
                <span
                    className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors duration-300 [&>svg]:w-5 [&>svg]:h-5 ${focused ? '[&>svg]:text-teal-600' : '[&>svg]:text-slate-400'}`}
                    aria-hidden="true"
                >
                    {icon}
                </span>
                <input
                    id={id}
                    className="input-field"
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    {...(inputProps as React.InputHTMLAttributes<HTMLInputElement>)}
                />
            </div>
        </div>
    );
}

/* Password field: show/hide toggle + optional strength meter. */

export function passwordScore(password: string): { score: number; label: string } {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    if (score <= 2) return { score, label: 'Weak' };
    if (score <= 3) return { score, label: 'Fair' };
    if (score <= 4) return { score, label: 'Strong' };
    return { score, label: 'Excellent' };
}

export function PasswordMeter({ password }: { password: string }) {
    if (!password) return null;
    const { score, label } = passwordScore(password);
    const pct = Math.min(100, (score / 5) * 100);
    const bar =
        score <= 2
            ? 'bg-red-500'
            : score <= 3
              ? 'bg-amber-500'
              : 'bg-teal-500';
    return (
        <div className="mt-2" aria-live="polite">
            <div
                className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                role="progressbar"
                aria-valuenow={score}
                aria-valuemin={0}
                aria-valuemax={5}
                aria-label={`Password strength: ${label}`}
            >
                <div
                    className={`h-full rounded-full transition-all duration-300 ${bar}`}
                    style={{ width: `${pct}%` }}
                />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Strength: <span className="font-medium">{label}</span>
            </p>
        </div>
    );
}

export function PasswordField({
    id,
    label,
    value,
    onChange,
    autoComplete,
    showMeter = false,
    placeholder = '••••••••',
    required = true,
    minLength,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (v: string) => void;
    autoComplete: string;
    showMeter?: boolean;
    placeholder?: string;
    required?: boolean;
    minLength?: number;
}) {
    const [focused, setFocused] = useState(false);
    const [visible, setVisible] = useState(false);
    return (
        <div className="space-y-2">
            <label
                htmlFor={id}
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 ml-1"
            >
                {label}
            </label>
            <div className={`relative transition-all duration-300 ${focused ? 'scale-[1.02]' : ''}`}>
                <input
                    id={id}
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    className="input-field !pl-12 !pr-12"
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    required={required}
                    minLength={minLength}
                />
                <span
                    className="absolute left-4 top-1/2 -translate-y-1/2 [&>svg]:w-5 [&>svg]:h-5"
                    aria-hidden="true"
                >
                    {/* lock icon slot: rendered by caller via CSS sibling? keep simple lock svg */}
                    <svg
                        className={`w-5 h-5 transition-colors duration-300 ${focused ? 'text-teal-600' : 'text-slate-400'}`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                </span>
                <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                    aria-pressed={visible}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                >
                    {visible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
            </div>
            {showMeter && <PasswordMeter password={value} />}
        </div>
    );
}

/* OTP step progress (signup 2-step flow). */

export function OtpProgress({ step }: { step: 'DETAILS' | 'OTP' }) {
    const otpActive = step === 'OTP';
    return (
        <div className="mb-8" aria-label="Signup progress">
            <div className="flex items-center gap-2 text-xs font-medium">
                <span className="text-teal-600 dark:text-teal-400">1. Details</span>
                <div
                    className="flex-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={otpActive ? 100 : 50}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Signup progress"
                >
                    <div
                        className="h-full bg-gradient-to-r from-teal-600 to-teal-500 transition-all duration-500"
                        style={{ width: otpActive ? '100%' : '50%' }}
                    />
                </div>
                <span className={otpActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}>
                    2. Verify
                </span>
            </div>
        </div>
    );
}

/* Resend-OTP countdown hook + button. */

const RESEND_SECONDS = 30;

export function useResendTimer() {
    const [secondsLeft, setSecondsLeft] = useState(0);
    const running = secondsLeft > 0;
    useEffect(() => {
        if (!running) return;
        const t = setInterval(() => {
            setSecondsLeft((s) => Math.max(0, s - 1));
        }, 1000);
        return () => clearInterval(t);
    }, [running]);
    const restart = () => setSecondsLeft(RESEND_SECONDS);
    return { secondsLeft, canResend: secondsLeft <= 0, restart };
}
