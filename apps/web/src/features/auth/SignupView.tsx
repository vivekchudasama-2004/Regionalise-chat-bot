'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/features/auth/model/auth-context';
import { buildConsentRecord } from '@/shared/lib/legal/consent';
import { Mail, User, Loader2, ArrowRight, Shield } from 'lucide-react';
import { apiClient } from '@/shared/lib/api/client';
import {
    AuthError,
    AuthField,
    AuthSplit,
    PasswordField,
    OtpProgress,
    useResendTimer,
} from '@/features/auth/components/AuthUI';

type Step = 'DETAILS' | 'OTP';

export default function SignupPage() {
    const [step, setStep] = useState<Step>('DETAILS');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');

    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [focusedOtp, setFocusedOtp] = useState(false);
    // COMP-H1 (DPDP/GDPR consent duty): explicit, versioned consent. The box
    // gates both steps — no consent, no account — and the record is stored in
    // the user's own Appwrite prefs as evidence (see buildConsentRecord).
    const [consent, setConsent] = useState(false);

    const router = useRouter();
    const { signup, updatePreferences } = useAuth();
    const { secondsLeft, canResend, restart } = useResendTimer();

    const validateDetails = (): string | null => {
        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();
        if (cleanName.length < 1 || cleanName.length > 100) return 'Please enter your full name (1–100 characters).';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return 'Please enter a valid email address.';
        if (password.length < 8 || password.length > 128) return 'Password must be 8–128 characters.';
        return null;
    };

    const handleSendOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!consent) {
            setError('Please accept the Privacy Policy and Terms to continue.');
            return;
        }
        const detailsError = validateDetails();
        if (detailsError) {
            setError(detailsError);
            return;
        }
        setLoading(true);
        setError(null);

        try {
            await apiClient.sendOtp(email.trim().toLowerCase(), name.trim());
            setStep('OTP');
            restart();
        } catch (err: unknown) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Failed to send OTP. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        if (!canResend) return;
        setResending(true);
        setError(null);
        try {
            await apiClient.sendOtp(email, name);
            restart();
        } catch (err: unknown) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Failed to resend code. Please try again.');
        } finally {
            setResending(false);
        }
    };

    const handleVerifyAndSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!consent) {
            setError('Please accept the Privacy Policy and Terms to continue.');
            setStep('DETAILS');
            return;
        }
        const detailsError = validateDetails();
        if (detailsError) {
            setError(detailsError);
            setStep('DETAILS');
            return;
        }
        const cleanOtp = otp.trim();
        if (!/^\d{6}$/.test(cleanOtp)) {
            setError('Please enter the 6-digit verification code.');
            return;
        }
        setLoading(true);
        setError(null);

        try {
            // 1. Verify OTP
            await apiClient.verifyOtp(email.trim().toLowerCase(), cleanOtp);

            // 2. Create Account (Appwrite)
            await signup(email.trim().toLowerCase(), password, name.trim());

            // 3. Record versioned consent evidence in the user's own prefs.
            // Account + session already exist, so a prefs-write failure must
            // not strand the user: surface it and route via sign-in, where
            // the consent panel re-records on next acceptance.
            try {
                await updatePreferences({ consent: buildConsentRecord() });
            } catch (prefsErr) {
                console.error('Consent record failed:', prefsErr);
                setError(
                    'Account created, but the consent record failed to save. ' +
                    'Please sign in — you will be asked to accept again.'
                );
                router.push('/login');
                return;
            }

            router.push('/dashboard');
        } catch (err: unknown) {
            console.error(err);
            setError(
                err instanceof Error
                    ? err.message
                    : 'Verification failed. Invalid OTP or password requirements not met.'
            );
        } finally {
            setLoading(false);
        }
    };

    const benefits = [
        'AI-powered health insights',
        'Lab report analysis',
        'Find nearby hospitals',
        'Private & encrypted',
    ];

    return (
        <AuthSplit
            railTitle="Start your health journey today"
            railSub="One workspace for chats, lab reports and nearby care — free to start."
            ticks={benefits}
        >
            <OtpProgress step={step} />

            <h2 className="authconsole__title" style={{ textAlign: 'left' }}>
                {step === 'DETAILS' ? 'Create account' : 'Verify email'}
            </h2>
            <p className="authconsole__sub" style={{ textAlign: 'left' }}>
                {step === 'DETAILS'
                    ? 'Get started with your free workspace today.'
                    : `We sent a code to ${email}. Please enter it below.`}
            </p>

            <div className="authconsole__body">
                <AuthError message={error} />

                        {/* Form */}
                        <form
                            onSubmit={step === 'DETAILS' ? handleSendOtp : handleVerifyAndSignup}
                            className="space-y-5"
                        >
                            {step === 'DETAILS' && (
                                <>
                                    <AuthField
                                        id="name"
                                        label="Full Name"
                                        icon={<User />}
                                        type="text"
                                        value={name}
                                        onChange={(
                                            e: React.ChangeEvent<HTMLInputElement>
                                        ) => setName(e.target.value)}
                                        autoComplete="name"
                                        placeholder="John Doe"
                                        required
                                    />

                                    <AuthField
                                        id="email"
                                        label="Email"
                                        icon={<Mail />}
                                        type="email"
                                        value={email}
                                        onChange={(
                                            e: React.ChangeEvent<HTMLInputElement>
                                        ) => setEmail(e.target.value)}
                                        autoComplete="email"
                                        placeholder="name@example.com"
                                        required
                                    />

                                    <PasswordField
                                        id="password"
                                        label="Password (min 8 characters)"
                                        value={password}
                                        onChange={setPassword}
                                        autoComplete="new-password"
                                        showMeter
                                        minLength={8}
                                    />

                                    <label
                                        htmlFor="consent"
                                        style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer', userSelect: 'none' }}
                                    >
                                        <input
                                            id="consent"
                                            type="checkbox"
                                            checked={consent}
                                            onChange={(e) => setConsent(e.target.checked)}
                                            required
                                            style={{ marginTop: 2, height: 22, width: 22, flexShrink: 0, accentColor: 'var(--health-ai-ember)' }}
                                        />
                                        <span style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--health-ai-muted)' }}>
                                            I agree to the{' '}
                                            <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="authconsole__link">
                                                Privacy Policy
                                            </Link>{' '}
                                            and{' '}
                                            <Link href="/terms" target="_blank" rel="noopener noreferrer" className="authconsole__link">
                                                Terms of Service
                                            </Link>
                                            , including AI processing of my health data by the
                                            listed providers.
                                        </span>
                                    </label>
                                </>
                            )}

                            {step === 'OTP' && (
                                <div>
                                    <label htmlFor="otp" className="authconsole__label">
                                        Verification Code
                                    </label>
                                    <div className="authconsole__control">
                                        <Shield
                                            className="w-5 h-5"
                                            aria-hidden="true"
                                            style={{
                                                position: 'absolute', left: 15, top: '50%',
                                                transform: 'translateY(-50%)',
                                                color: focusedOtp ? 'var(--health-ai-ember-deep)' : 'var(--health-ai-muted)',
                                            }}
                                        />
                                        <input
                                            id="otp"
                                            type="text"
                                            value={otp}
                                            onChange={(e) => setOtp(e.target.value)}
                                            onFocus={() => setFocusedOtp(true)}
                                            onBlur={() => setFocusedOtp(false)}
                                            className="authconsole__otp"
                                            style={{ paddingLeft: 44 }}
                                            placeholder="123456"
                                            maxLength={6}
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            required
                                            // SMS-autofill mutates OTP fields pre-hydration.
                                            suppressHydrationWarning
                                        />
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 }}>
                                        <button
                                            type="button"
                                            onClick={() => setStep('DETAILS')}
                                            className="authconsole__link"
                                            style={{ fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', minHeight: 44 }}
                                        >
                                            Change email or details
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleResend}
                                            disabled={!canResend || resending}
                                            className="authconsole__link"
                                            style={{ fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', minHeight: 44, opacity: (!canResend || resending) ? 0.5 : 1 }}
                                        >
                                            {resending
                                                ? 'Sending…'
                                                : canResend
                                                  ? 'Resend code'
                                                  : `Resend in ${secondsLeft}s`}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Submit Button */}
                            <button type="submit" disabled={loading} className="authconsole__submit">
                                {loading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                                ) : (
                                    <>
                                        {step === 'DETAILS'
                                            ? 'Send Verification Code'
                                            : 'Verify & Create Account'}
                                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                    </>
                                )}
                            </button>
                        </form>
            </div>

                        {/* Sign In Link */}
                        <p className="authconsole__foot">
                            Already have an account?{' '}
                            <Link href="/login" className="authconsole__link">
                                Sign in
                            </Link>
                        </p>
                        <p className="authconsole__fine">
                            <Link href="/privacy">Privacy Policy</Link>
                            {' · '}
                            <Link href="/terms">Terms of Service</Link>
                        </p>
        </AuthSplit>
    );
}
