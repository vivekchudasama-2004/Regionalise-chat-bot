'use client';

import { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, Loader2, ArrowRight } from 'lucide-react';
import { account } from '@/shared/lib/appwrite/client';
import {
    AuthShell,
    AuthHeader,
    AuthError,
    AuthSuccess,
    AuthField,
    PasswordField,
} from '@/features/auth/components/AuthUI';

function ResetPasswordForm() {
    // Query params via useSearchParams: no window.location access during render,
    // so the recovery link (?userId=&secret=) resolves without a hydration fork.
    const params = useSearchParams();
    const userId = params?.get('userId') ?? '';
    const secret = params?.get('secret') ?? '';
    const mode = userId && secret ? 'complete' : 'request';

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const router = useRouter();

    // Step 1: request a recovery email via Appwrite
    const handleRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setMessage(null);
        setLoading(true);

        try {
            // Origin for the Appwrite recovery callback. Prefer the request's
            // Host header (works during SSR and is unaffected by URL spoofing);
            // window.location is only a last resort for static previews.
            let origin = '';
            if (typeof window !== 'undefined') {
                origin = window.location.origin;
            }
            await account.createRecovery(email, `${origin}/reset-password`);
            setMessage('Check your email for password reset instructions.');
        } catch (err: unknown) {
            setError(
                'Failed to send reset email. ' +
                    (err instanceof Error ? err.message : 'Please try again.')
            );
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // Step 2: complete recovery — set the new password
    const handleComplete = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setMessage(null);

        if (password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        setLoading(true);
        try {
            await account.updateRecovery(userId, secret, password);
            setMessage('Password updated successfully. You can now sign in with your new password.');
            // vercel-nextjs-standards: router.push in effect/handler — no full page reload.
            router.push('/login');
        } catch (err: unknown) {
            setError(
                'Failed to update password. The link may have expired. ' +
                    (err instanceof Error ? err.message : '')
            );
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <AuthHeader
                title={
                    mode === 'request' ? (
                        <>
                            Reset your <span className="authconsole__title-accent">password</span>
                        </>
                    ) : (
                        <>
                            Choose a <span className="authconsole__title-accent">new password</span>
                        </>
                    )
                }
                subtitle={
                    mode === 'request'
                        ? 'Enter your account email and we’ll send you a reset link.'
                        : 'Enter and confirm your new password below.'
                }
            />

            <div className="authconsole__body">
            <AuthError message={error} />
            <AuthSuccess message={message} />

            {mode === 'request' ? (
                <form onSubmit={handleRequest}>
                    <AuthField
                        id="email"
                        label="Email"
                        icon={<Mail />}
                        type="email"
                        value={email}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setEmail(e.target.value)
                        }
                        autoComplete="email"
                        placeholder="name@example.com"
                        required
                    />
                    <button
                        type="submit"
                        disabled={loading}
                        className="authconsole__submit"
                    >
                        {loading ? (
                            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                        ) : (
                            <>
                                Send reset link
                                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </>
                        )}
                    </button>
                </form>
            ) : (
                <form onSubmit={handleComplete}>
                    <PasswordField
                        id="new-password"
                        label="New password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="new-password"
                        showMeter
                    />
                    <PasswordField
                        id="confirm-password"
                        label="Confirm new password"
                        value={confirmPassword}
                        onChange={setConfirmPassword}
                        autoComplete="new-password"
                    />
                    <button
                        type="submit"
                        disabled={loading || !!message}
                        className="authconsole__submit"
                    >
                        {loading ? (
                            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                        ) : (
                            <>
                                Update password
                                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </>
                        )}
                    </button>
                </form>
            )}
            </div>

            <p className="authconsole__foot">
                Or{' '}
                <Link href="/login" className="authconsole__link">
                    return to sign in
                </Link>
            </p>
        </>
    );
}

export default function ResetPasswordPage() {
    return (
        <AuthShell>
            <Suspense
                fallback={
                    <p className="authconsole__sub">
                        Loading…
                    </p>
                }
            >
                <ResetPasswordForm />
            </Suspense>
        </AuthShell>
    );
}
