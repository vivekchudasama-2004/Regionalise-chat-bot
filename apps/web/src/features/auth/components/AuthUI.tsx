'use client';

/* components/auth/components/AuthUI.tsx — console auth kit (v2 redesign).
 * WHY: login / signup / reset-password share this shell; one always-dark
 * night console (fixed ramp + invariant tokens) restyles all three at once.
 * Same exports + props as before — screens keep their logic untouched. */

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, Check, Eye, EyeOff, Shield } from 'lucide-react';
import './auth-console.css';

export function AuthShell({
    children,
    maxWidth = 'max-w-md',
}: {
    children: ReactNode;
    maxWidth?: string;
}) {
    return (
        <div className="authconsole">
            <Link href="/" className="authconsole__back">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Home</span>
            </Link>
            <div className={`authconsole__col ${maxWidth}`}>
                <Link href="/" className="authconsole__brand" aria-label="Health AI home">
                    <span className="authconsole__mark" aria-hidden="true">
                        <Activity className="w-6 h-6" />
                    </span>
                    <span className="authconsole__word">Health AI</span>
                </Link>
                <div className="authconsole__card">{children}</div>
                <div className="authconsole__trust">
                    <span className="inline-flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                        HTTPS encrypted
                    </span>
                    <span className="authconsole__trust-dot" aria-hidden="true" />
                    <span>Your data stays private</span>
                    <span className="authconsole__trust-dot" aria-hidden="true" />
                    <span>AI guidance, not diagnosis</span>
                </div>
            </div>
        </div>
    );
}

/* Wide split shell for signup: benefits rail (desktop) + form pane. */
export function AuthSplit({
    children,
    railTitle,
    railSub,
    ticks,
}: {
    children: ReactNode;
    railTitle: ReactNode;
    railSub: string;
    ticks: string[];
}) {
    return (
        <div className="authconsole">
            <Link href="/" className="authconsole__back">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Home</span>
            </Link>
            <div className="authconsole__split">
                <div className="authconsole__rail" aria-hidden="true">
                    <span className="authconsole__mark">
                        <Activity className="w-6 h-6" />
                    </span>
                    <p className="authconsole__rail-title">{railTitle}</p>
                    <p className="authconsole__rail-sub">{railSub}</p>
                    <ul className="authconsole__ticks">
                        {ticks.map((tick) => (
                            <li key={tick}>
                                <span className="authconsole__tick">
                                    <Check className="w-3.5 h-3.5" />
                                </span>
                                {tick}
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="authconsole__pane">{children}</div>
            </div>
        </div>
    );
}

export function AuthHeader({ title, subtitle }: { title: ReactNode; subtitle: string }) {
    return (
        <div style={{ marginBottom: 4 }}>
            <h1 className="authconsole__title">{title}</h1>
            <p className="authconsole__sub">{subtitle}</p>
        </div>
    );
}

export function AuthError({ message }: { message: string | null }) {
    if (!message) return null;
    return <div role="alert" className="authconsole__error">{message}</div>;
}

export function AuthSuccess({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <div role="status" className="authconsole__error" style={{ borderColor: 'var(--health-ai-ember-soft)' }}>
            {message}
        </div>
    );
}

/* Uniform input field with icon. */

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
        <div className="authconsole__field">
            <label htmlFor={id} className="authconsole__label">
                {label}
            </label>
            <div className={focused ? 'authconsole__control authconsole__control--focus' : 'authconsole__control'}>
                <span className="authconsole__icon" aria-hidden="true">
                    {icon}
                </span>
                <input
                    id={id}
                    className="authconsole__input"
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    // Autofill + password-manager extensions mutate email fields
                    // before hydration; values are client state anyway, so the
                    // mismatch warning is suppressed on purpose (not a bug).
                    suppressHydrationWarning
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
    return (
        <div className="authconsole__meter" aria-live="polite">
            <div
                className="authconsole__meter-track"
                role="progressbar"
                aria-valuenow={score}
                aria-valuemin={0}
                aria-valuemax={5}
                aria-label={`Password strength: ${label}`}
            >
                <div className="authconsole__meter-fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="authconsole__meter-label">
                Strength: <span style={{ color: 'var(--health-ai-ink)', fontWeight: 600 }}>{label}</span>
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
        <div className="authconsole__field">
            <label htmlFor={id} className="authconsole__label">
                {label}
            </label>
            <div className={focused ? 'authconsole__control authconsole__control--focus' : 'authconsole__control'}>
                <input
                    id={id}
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    className="authconsole__input"
                    style={{ paddingRight: 52 }}
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    required={required}
                    minLength={minLength}
                    // See AuthField: password managers mutate these pre-hydration.
                    suppressHydrationWarning
                />
                <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                    aria-pressed={visible}
                    className="authconsole__eye"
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
        <div className="authconsole__steps" aria-label="Signup progress">
            <div className="authconsole__steps-row">
                <span style={{ color: 'var(--health-ai-ember-deep)' }}>1. Details</span>
                <div
                    className="authconsole__steps-track"
                    role="progressbar"
                    aria-valuenow={otpActive ? 100 : 50}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Signup progress"
                >
                    <div
                        className="authconsole__steps-fill"
                        style={{ width: otpActive ? '100%' : '50%' }}
                    />
                </div>
                <span style={{ color: otpActive ? 'var(--health-ai-ember-deep)' : 'var(--health-ai-muted)' }}>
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
