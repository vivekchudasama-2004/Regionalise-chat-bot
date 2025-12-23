'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Mail, Lock, User, Loader2, ArrowRight, Github } from 'lucide-react';
import { Spotlight } from '@/components/ui/Spotlight';
import { Meteors } from '@/components/ui/Meteors';

export default function SignupPage() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();
    const { signup } = useAuth();

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            await signup(email, password, name);
            router.push('/dashboard');
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to create account. Password must be at least 8 characters.');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignup = async () => {
        alert("Google Signup requires PocketBase configuration.");
    };

    return (
        <div className="min-h-screen bg-background text-foreground antialiased bg-grid-black/[0.02] dark:bg-grid-white/[0.02] flex items-center justify-center relative overflow-hidden p-4">
            <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="white" />

            <Link
                href="/"
                className="absolute top-8 left-8 z-50 flex items-center gap-2 text-neutral-500 hover:text-black dark:hover:text-white transition-colors text-sm font-medium"
            >
                <ArrowRight className="w-4 h-4 rotate-180" />
                Back to Home
            </Link>

            <div className="max-w-md w-full relative z-10 glass-card-dark rounded-2xl p-8 md:p-10 shadow-[0_0_50px_-12px_rgba(255,255,255,0.1)]">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-neutral-50 to-neutral-400">
                        Create account
                    </h1>
                    <p className="text-neutral-400 text-sm mt-2">
                        Get started with your free workspace today.
                    </p>
                </div>

                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 mb-6 text-red-400 text-sm text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSignup} className="space-y-4">
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-neutral-300 ml-1">Full Name</label>
                        <div className="relative group">
                            <User className="absolute left-3 top-3 h-4 w-4 text-neutral-500 group-focus-within:text-white transition-colors" />
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full bg-neutral-900/50 border border-white/10 rounded-xl px-10 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-white/20 transition-all"
                                placeholder="John Doe"
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-medium text-neutral-300 ml-1">Email</label>
                        <div className="relative group">
                            <Mail className="absolute left-3 top-3 h-4 w-4 text-neutral-500 group-focus-within:text-white transition-colors" />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full bg-neutral-900/50 border border-white/10 rounded-xl px-10 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-white/20 transition-all"
                                placeholder="name@example.com"
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-medium text-neutral-300 ml-1">Password</label>
                        <div className="relative group">
                            <Lock className="absolute left-3 top-3 h-4 w-4 text-neutral-500 group-focus-within:text-white transition-colors" />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-neutral-900/50 border border-white/10 rounded-xl px-10 py-2.5 text-sm text-white placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-white/20 transition-all"
                                placeholder="••••••••"
                                required
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-white text-black text-sm font-semibold rounded-xl py-2.5 hover:bg-neutral-200 transition-colors shadow-[0_0_20px_-5px_rgba(255,255,255,0.3)] disabled:opacity-50 disabled:shadow-none mt-2"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Create Account'}
                    </button>
                </form>

                <div className="relative my-8">
                    <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-white/10"></div>
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-black px-2 text-neutral-500">Or sign up with</span>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <button
                        type="button"
                        onClick={handleGoogleSignup}
                        disabled={loading}
                        className="flex items-center justify-center gap-2 bg-neutral-900/50 border border-white/10 rounded-xl py-2.5 text-sm font-medium text-neutral-300 hover:bg-white/5 hover:text-white transition-all"
                    >
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                fill="#4285F4"
                            />
                            <path
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                fill="#34A853"
                            />
                            <path
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.26-.19-.58z"
                                fill="#FBBC05"
                            />
                            <path
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                fill="#EA4335"
                            />
                        </svg>
                        Google
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        className="flex items-center justify-center gap-2 bg-neutral-900/50 border border-white/10 rounded-xl py-2.5 text-sm font-medium text-neutral-300 hover:bg-white/5 hover:text-white transition-all"
                    >
                        <Github className="w-4 h-4" />
                        GitHub
                    </button>
                </div>

                <div className="mt-8 text-center text-sm text-neutral-500">
                    Already have an account?{' '}
                    <Link href="/login" className="text-white font-medium hover:underline">
                        Sign in
                    </Link>
                </div>
            </div>

            <Meteors number={20} className="top-0 -right-20" />
        </div>
    );
}
