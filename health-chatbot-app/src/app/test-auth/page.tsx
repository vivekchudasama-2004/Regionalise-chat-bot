'use client';

import { useState, useEffect } from 'react';
import { client, account } from '@/lib/appwrite';

export default function TestAuthPage() {
    const [status, setStatus] = useState('Testing...');
    const [config, setConfig] = useState<any>({});
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        // Expose config (careful with secrets, but these are public safe)
        // Access private properties if possible for debugging, but TS prevents it.
        // We can just print what we think it is.
        const endpoint = (client as any).config?.endpoint || 'Unknown';
        const project = (client as any).config?.project || 'Unknown';

        setConfig({
            endpoint,
            project
        });

        const testConnection = async () => {
            try {
                // Try to get a session (expected to fail if not logged in, but should not CORS)
                await account.get();
                setStatus('Connected (User Logged In)');
            } catch (err: any) {
                if (err.message === 'User (role: guests) missing scope (account)') {
                    setStatus('Connected (Guest - CORS Working)');
                } else {
                    setError(err.message);
                    setStatus('Failed');
                }
            }
        };

        testConnection();
    }, []);

    return (
        <div className="p-10 font-mono">
            <h1 className="text-2xl font-bold mb-4">Auth Debugger</h1>

            <div className="mb-6 p-4 border rounded bg-slate-100 dark:bg-slate-800">
                <h2 className="font-bold mb-2">Configuration</h2>
                <p><strong>Endpoint:</strong> {config.endpoint}</p>
                <p><strong>Project ID:</strong> {config.project}</p>
                <p><strong>Environment:</strong> {process.env.NODE_ENV}</p>
            </div>

            <div className={`p-4 border rounded ${error ? 'bg-red-100 border-red-300 text-red-800' : 'bg-green-100 border-green-300 text-green-800'}`}>
                <h2 className="font-bold mb-2">Connection Status</h2>
                <p className="text-lg">{status}</p>
                {error && (
                    <div className="mt-2">
                        <p><strong>Error:</strong> {error}</p>
                        <p className="text-sm mt-1">If this says "Network Error" or "Failed to fetch", it is likely CORS.</p>
                    </div>
                )}
            </div>

            <div className="mt-8">
                <p className="text-sm text-gray-500">
                    If Endpoint is `nyc.cloud.appwrite.io`, the deployment is OLD. <br />
                    If Project ID does not match your URL in Appwrite Console, it is WRONG.
                </p>
            </div>
        </div>
    );
}
