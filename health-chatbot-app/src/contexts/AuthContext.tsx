'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { account, avatars } from '@/lib/appwrite';
import { User } from '@/types';
import { useRouter } from 'next/navigation';
import { ID } from 'appwrite';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAdmin: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (email: string, password: string, name: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    isAdmin: false,
    login: async () => { },
    signup: async () => { },
    logout: () => { },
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
            // Ignore if no session exists or if it fails for other reasons (e.g. network)
            // We proceed to try to create a new session anyway.
        }

        // Appwrite createEmailPasswordSession takes (email, password)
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

    const isAdmin = user?.role === 'admin';

    return (
        <AuthContext.Provider value={{ user, loading, isAdmin, login, signup, logout }}>
            {children}
        </AuthContext.Provider>
    );
}
