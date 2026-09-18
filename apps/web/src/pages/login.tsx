'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/auth/model/auth-context';
import { Mail, Loader2, ArrowRight } from 'lucide-react';
import {
    AuthShell,
    AuthHeader,
    AuthError,
    AuthField,
    PasswordField,
} from '@/components/auth/components/AuthUI';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();
    const { login } = useAuth();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            await login(email, password);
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
                        Welcome <span className="fx-gradient-text">back</span>
                    </>
                }
                subtitle="Enter your credentials to access your workspace."
            />

            <AuthError message={error} />

            <form onSubmit={handleLogin} className="space-y-5">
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
                    />
                    <div className="flex justify-end mt-2">
                        <Link
                            href="/reset-password"
                            className="text-xs text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                        >
                            Forgot password?
                        </Link>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="fx-glow-btn w-full btn-primary flex items-center justify-center gap-2 group rounded-xl"
                >
                    {loading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                        <>
                            Sign In
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                        </>
                    )}
                </button>
            </form>

            <p className="mt-8 text-center text-slate-500 dark:text-slate-400">
                Don&apos;t have an account?{' '}
                <Link href="/signup" className="link-teal">
                    Sign up
                </Link>
            </p>
        </AuthShell>
    );
}
