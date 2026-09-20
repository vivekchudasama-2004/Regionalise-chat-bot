'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { account, avatars } from '@/shared/lib/appwrite/client';
import { authedFetch, mintSessionCookie, clearSessionCookie } from '@/shared/lib/api/auth';
import { API_BASE_URL } from '@/shared/lib/config/env';
import { User } from '@/shared/types';
import { useRouter } from 'next/navigation';
import { ID } from 'appwrite';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAdmin: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (email: string, password: string, name: string) => Promise<void>;
    logout: () => void;
    updatePreferences: (prefs: Partial<User['prefs']>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    isAdmin: false,
    login: async () => { },
    signup: async () => { },
    logout: () => { },
    updatePreferences: async () => { },
});

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};

// Session cookie is minted server-side by /api/auth/session (HMAC-signed,
// HttpOnly) after verifying the Appwrite JWT. Page JS never writes it — the
// old client-written `session=1` cookie was trivially forgeable.
// HTTP lives in shared/lib/api/auth (mintSessionCookie/clearSessionCookie);
// this file owns session state only.

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const loadUser = async () => {
            try {
                const sessionUser = await account.get();
                // Get avatar
                const avatarUrl = avatars.getInitials(sessionUser.name).toString();

                setUser({
                    uid: sessionUser.$id,
                    email: sessionUser.email,
                    displayName: sessionUser.name,
                    photoURL: avatarUrl,

                    emailVerified: sessionUser.emailVerification,
                    createdAt: new Date(sessionUser.$createdAt),
                    lastActive: new Date(sessionUser.$updatedAt),
                    prefs: sessionUser.prefs || {}, // Load preferences from Appwrite
                    role: sessionUser.prefs?.role === 'admin' ? 'admin' : 'user', // Dynamic Role from Prefs
                    settings: {
                        defaultMaxTokens: 150,
                        defaultTemperature: 0.7,
                        defaultTopP: 0.9,
                        notifications: true,
                        theme: 'system',
                    },
                    stats: {
                        totalChats: 0,
                        totalMessages: 0,
                        totalReports: 0,
                    },
                });
                // Mint the HMAC-signed session cookie (fire and forget).
                mintSessionCookie().catch(err => console.error("Session mint Error:", err));
            } catch {
                // Not logged in
                clearSessionCookie().catch(err => console.error("Session clear Error:", err));
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        loadUser();
    }, []);

    const login = async (email: string, password: string) => {
        try {
            await account.deleteSession('current');
        } catch {
            // Ignore if no session exists
        }

        await account.createEmailPasswordSession(email, password);
        const sessionUser = await account.get();
        const avatarUrl = avatars.getInitials(sessionUser.name).toString();

        setUser({
            uid: sessionUser.$id,
            email: sessionUser.email,
            displayName: sessionUser.name,
            photoURL: avatarUrl,

            emailVerified: sessionUser.emailVerification,
            createdAt: new Date(sessionUser.$createdAt),
            lastActive: new Date(sessionUser.$updatedAt),
            prefs: sessionUser.prefs || {},
            role: sessionUser.prefs?.role === 'admin' ? 'admin' : 'user',
            settings: {
                defaultMaxTokens: 150,
                defaultTemperature: 0.7,
                defaultTopP: 0.9,
                notifications: true,
                theme: 'system',
            },
            stats: {
                totalChats: 0,
                totalMessages: 0,
                totalReports: 0,
            },
        });
        // Mint the HMAC-signed session cookie (fire and forget).
        mintSessionCookie().catch(err => console.error("Session mint Error:", err));

        // Login notification (fire and forget): JWT-bound — the backend
        // derives identity from the token, client fields are hints only.
        authedFetch(`${API_BASE_URL}/notifications/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ timestamp: new Date().toISOString() }),
        }).catch(err => console.error("Notification Error:", err));
    };

    const signup = async (email: string, password: string, name: string) => {
        await account.create(ID.unique(), email, password, name);
        await login(email, password);
    };

    const logout = async () => {
        try {
            await account.deleteSession('current');
            clearSessionCookie().catch(err => console.error("Session clear Error:", err));
            setUser(null);
            router.push('/login');
        } catch (error) {
            console.error('Logout failed', error);
        }
    };

    // Privilege-escalation guard: Appwrite prefs are user-writable, so the
    // client must NEVER persist `role`. Admin status is granted out-of-band
    // (Appwrite console / server function) and only *read* here. Any `role`
    // key in an update is stripped before updatePrefs.
    const updatePreferences = async (newPrefs: Partial<User['prefs']>) => {
        if (!user) return;
        try {
            const { role: _forbidden, ...safePrefs } = newPrefs as Record<string, unknown>;
            const updatedPrefs = { ...user.prefs, ...safePrefs };
            await account.updatePrefs(updatedPrefs);
            setUser(prev => prev ? { ...prev, prefs: updatedPrefs } : null);
        } catch (error) {
            console.error('Failed to update preferences', error);
            throw error;
        }
    };

    const isAdmin = user?.role === 'admin';

    return (
        <AuthContext.Provider value={{ user, loading, isAdmin, login, signup, logout, updatePreferences }}>
            {children}
        </AuthContext.Provider>
    );
}
