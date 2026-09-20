'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/features/auth/model/auth-context';
import { Mail, Loader2, ArrowRight } from 'lucide-react';
import {
    AuthShell,
    AuthHeader,
    AuthError,
    AuthField,
    PasswordField,
} from '@/features/auth/components/AuthUI';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();
    const { login } = useAuth();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setError('Please enter a valid email address.');
            return;
        }
        if (!password || password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            await login(cleanEmail, password);
            router.push('/dashboard');
        } catch (err: unknown) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Invalid email or password.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell>
            <AuthHeader
                title={
                    <>
                        Welcome <span className="authconsole__title-accent">back</span>
                    </>
                }
                subtitle="Enter your credentials to access your workspace."
            />

            <div className="authconsole__body">
            <AuthError message={error} />

            <form onSubmit={handleLogin}>
                <AuthField
                    id="email"
                    label="Email"
                    icon={<Mail />}
                    type="email"
                    value={email}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="name@example.com"
                    required
                />

                <div>
                    <PasswordField
                        id="password"
                        label="Password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="current-password"
                        minLength={8}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                        <Link href="/reset-password" className="authconsole__link" style={{ fontSize: 13 }}>
                            Forgot password?
                        </Link>
                    </div>
                </div>

                <button type="submit" disabled={loading} className="authconsole__submit">
                    {loading ? (
                        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    ) : (
                        <>
                            Sign In
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </>
                    )}
                </button>
            </form>
            </div>

            <p className="authconsole__foot">
                Don&apos;t have an account?{' '}
                <Link href="/signup" className="authconsole__link">
                    Sign up
                </Link>
            </p>
            <p className="authconsole__fine">
                <Link href="/privacy">Privacy Policy</Link>
                {' · '}
                <Link href="/terms">Terms of Service</Link>
            </p>
        </AuthShell>
    );
}
