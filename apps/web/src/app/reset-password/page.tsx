'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { account } from '@/lib/appwrite/client';

type Mode = 'request' | 'complete';

export default function ResetPasswordPage() {
    const [mode, setMode] = useState<Mode>('request');
    const [userId, setUserId] = useState('');
    const [secret, setSecret] = useState('');

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Password recovery links land here with ?userId=&secret= â€” switch to
    // the "set a new password" step when they're present.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const uid = params.get('userId') || '';
        const sec = params.get('secret') || '';
        if (uid && sec) {
            setUserId(uid);
            setSecret(sec);
            setMode('complete');
        }
    }, []);

    // Step 1: request a recovery email via Appwrite
    const handleRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setMessage('');
        setLoading(true);

        try {
            await account.createRecovery(email, `${window.location.origin}/reset-password`);
            setMessage('Check your email for password reset instructions.');
        } catch (err: any) {
            setError('Failed to send reset email. ' + (err?.message || 'Please try again.'));
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // Step 2: complete recovery â€” set the new password
    const handleComplete = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setMessage('');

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
        } catch (err: any) {
            setError('Failed to update password. The link may have expired. ' + (err?.message || ''));
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8">
                <div>
                    <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
                        {mode === 'request' ? 'Reset your password' : 'Choose a new password'}
                    </h2>
                    <p className="mt-2 text-center text-sm text-gray-600">
                        Or{' '}
                        <Link href="/login" className="font-medium text-blue-600 hover:text-blue-500">
                            return to sign in
                        </Link>
                    </p>
                </div>

                {mode === 'request' ? (
                    <form className="mt-8 space-y-6" onSubmit={handleRequest}>
                        <div className="rounded-md shadow-sm -space-y-px">
                            <div>
                                <input
                                    type="email"
                                    required
                                    className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                                    placeholder="Email address"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                        </div>

                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        {message && <div className="text-green-500 text-sm text-center">{message}</div>}

                        <div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                            >
                                {loading ? 'Sending email...' : 'Send reset link'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <form className="mt-8 space-y-6" onSubmit={handleComplete}>
                        <div className="rounded-md shadow-sm -space-y-px">
                            <div>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                                    placeholder="New password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                            <div>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                                    placeholder="Confirm new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                />
                            </div>
                        </div>

                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        {message && <div className="text-green-500 text-sm text-center">{message}</div>}

                        <div>
                            <button
                                type="submit"
                                disabled={loading || !!message}
                                className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                            >
                                {loading ? 'Updating password...' : 'Update password'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
