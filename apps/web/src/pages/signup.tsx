'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/auth/model/auth-context';
import { Mail, User, Loader2, Activity, ArrowRight, Check, Shield } from 'lucide-react';
import { apiClient } from '@/shared/lib/api/client';
import { AuroraBackground } from '@/shared/components/fx';
import {
    AuthError,
    AuthField,
    PasswordField,
    OtpProgress,
    useResendTimer,
} from '@/components/auth/components/AuthUI';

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

    const router = useRouter();
    const { signup } = useAuth();
    const { secondsLeft, canResend, restart } = useResendTimer();

    const handleSendOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            await apiClient.sendOtp(email, name);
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
        setLoading(true);
        setError(null);

        try {
            // 1. Verify OTP
            await apiClient.verifyOtp(email, otp);

            // 2. Create Account (Appwrite)
            await signup(email, password, name);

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
        <div className="min-h-screen bg-gradient-medical bg-grid-pattern flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute inset-0 -z-10 pointer-events-none">
                <AuroraBackground variant="blue" />
                <div className="absolute inset-0 fx-grid" />
            </div>

            {/* Back Button */}
            <Link
                href="/"
                className="absolute top-6 left-6 flex items-center gap-2 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition-all duration-300 group z-20"
            >
                <ArrowRight className="w-4 h-4 rotate-180 group-hover:-translate-x-1 transition-transform duration-300" />
                <span className="text-sm font-medium">Back to Home</span>
            </Link>

            {/* Main Container */}
            <div className="w-full max-w-5xl relative z-10 grid lg:grid-cols-2 gap-8 lg:gap-16 items-center">
                {/* Left - Benefits Panel */}
                <div className="hidden lg:block animate-fade-in-up">
                    <Link href="/" className="flex items-center gap-3 mb-10 group">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-teal-500/30 group-hover:shadow-teal-500/50 transition-all duration-500 group-hover:scale-110">
                            <Activity className="w-6 h-6" />
                        </div>
                        <span className="text-2xl font-bold text-slate-800 dark:text-white">
                            Health AI
                        </span>
                    </Link>

                    <h1 className="text-4xl font-bold text-slate-900 dark:text-white mb-4 leading-tight">
                        Start your health journey today
                    </h1>
                    <p className="text-lg text-slate-600 dark:text-slate-400 mb-10">
                        Get started with your free workspace today.
                    </p>

                    <div className="space-y-4">
                        {benefits.map((benefit, idx) => (
                            <div
                                key={idx}
                                className="flex items-center gap-3 group"
                                style={{ animationDelay: `${idx * 100 + 200}ms` }}
                            >
                                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center text-white shadow-md group-hover:scale-110 transition-transform duration-300">
                                    <Check className="w-4 h-4" />
                                </div>
                                <span className="text-slate-700 dark:text-slate-300 font-medium group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors duration-300">
                                    {benefit}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right - Form Card */}
                <div className="animate-fade-in-up animation-delay-100">
                    {/* Mobile Logo */}
                    <div className="lg:hidden flex justify-center mb-8">
                        <Link href="/" className="flex items-center gap-3 group">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center text-white shadow-lg">
                                <Activity className="w-5 h-5" />
                            </div>
                            <span className="text-xl font-bold text-slate-800 dark:text-white">
                                Health AI
                            </span>
                        </Link>
                    </div>

                    <div className="glass-card rounded-3xl p-8 md:p-10">
                        <OtpProgress step={step} />

                        {/* Header */}
                        <div className="mb-8">
                            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                                {step === 'DETAILS' ? 'Create account' : 'Verify Email'}
                            </h2>
                            <p className="text-slate-500 dark:text-slate-400">
                                {step === 'DETAILS'
                                    ? 'Get started with your free workspace today.'
                                    : `We sent a code to ${email}. Please enter it below.`}
                            </p>
                        </div>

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
                                        label="Password"
                                        value={password}
                                        onChange={setPassword}
                                        autoComplete="new-password"
                                        showMeter
                                    />
                                </>
                            )}

                            {step === 'OTP' && (
                                <div className="space-y-2">
                                    <label
                                        htmlFor="otp"
                                        className="block text-sm font-medium text-slate-700 dark:text-slate-300 ml-1"
                                    >
                                        Verification Code
                                    </label>
                                    <div
                                        className={`relative transition-all duration-300 ${focusedOtp ? 'scale-[1.02]' : ''}`}
                                    >
                                        <Shield
                                            className={`absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 transition-colors duration-300 ${focusedOtp ? 'text-teal-600' : 'text-slate-400'}`}
                                        />
                                        <input
                                            id="otp"
                                            type="text"
                                            value={otp}
                                            onChange={(e) => setOtp(e.target.value)}
                                            onFocus={() => setFocusedOtp(true)}
                                            onBlur={() => setFocusedOtp(false)}
                                            className="input-field tracking-widest text-center text-lg font-bold"
                                            placeholder="123456"
                                            maxLength={6}
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            required
                                        />
                                    </div>
                                    <div className="flex items-center justify-between pt-1">
                                        <button
                                            type="button"
                                            onClick={() => setStep('DETAILS')}
                                            className="text-xs text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300"
                                        >
                                            Change email or details
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleResend}
                                            disabled={!canResend || resending}
                                            className="text-xs text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 disabled:opacity-50 disabled:cursor-not-allowed"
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
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full btn-primary flex items-center justify-center gap-2 group"
                            >
                                {loading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <>
                                        {step === 'DETAILS'
                                            ? 'Send Verification Code'
                                            : 'Verify & Create Account'}
                                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                                    </>
                                )}
                            </button>
                        </form>

                        {/* Sign In Link */}
                        <p className="mt-8 text-center text-slate-500 dark:text-slate-400">
                            Already have an account?{' '}
                            <Link href="/login" className="link-teal">
                                Sign in
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
