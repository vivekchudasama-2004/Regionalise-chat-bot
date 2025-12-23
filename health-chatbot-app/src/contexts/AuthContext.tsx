'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { account, avatars } from '@/lib/appwrite';
import { User } from '@/types';
import { useRouter } from 'next/navigation';
import { ID } from 'appwrite';
import { apiClient } from '@/lib/api-client';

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
                    role: sessionUser.email === 'vivekchudasama39@gmail.com' ? 'admin' : 'user',
                    emailVerified: sessionUser.emailVerification,
                    createdAt: new Date(sessionUser.$createdAt),
                    lastActive: new Date(sessionUser.$updatedAt),
                    prefs: sessionUser.prefs || {}, // Load preferences from Appwrite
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
            } catch (error) {
                // Not logged in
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
        } catch (error) {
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
            role: sessionUser.email === 'vivekchudasama39@gmail.com' ? 'admin' : 'user',
            emailVerified: sessionUser.emailVerification,
            createdAt: new Date(sessionUser.$createdAt),
            lastActive: new Date(sessionUser.$updatedAt),
            prefs: sessionUser.prefs || {},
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

        // Send login notification (fire and forget)
        apiClient.sendLoginNotification({
            userId: sessionUser.$id,
            email: sessionUser.email,
            name: sessionUser.name,
            timestamp: new Date().toISOString()
        }).catch(err => console.error("Notification Error:", err));
    };

    const signup = async (email: string, password: string, name: string) => {
        await account.create(ID.unique(), email, password, name);
        await login(email, password);
    };

    const logout = async () => {
        try {
            await account.deleteSession('current');
            setUser(null);
            router.push('/login');
        } catch (error) {
            console.error('Logout failed', error);
        }
    };

    const updatePreferences = async (newPrefs: Partial<User['prefs']>) => {
        if (!user) return;
        try {
            const updatedPrefs = { ...user.prefs, ...newPrefs };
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
