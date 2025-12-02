'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { getUserData } from '@/lib/firebase/auth';
import { User } from '@/types';
import { mockAuth } from '@/lib/mock-auth';

interface AuthContextType {
    user: User | null;
    firebaseUser: FirebaseUser | null;
    loading: boolean;
    isAdmin: boolean;
    isMockMode: boolean;
    login: (email: string) => Promise<void>;
    signup: (email: string, name: string) => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    firebaseUser: null,
    loading: true,
    isAdmin: false,
    isMockMode: false,
    login: async () => { },
    signup: async () => { },
    logout: async () => { },
});

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};

export function AuthProvider({ children }: { children: ReactNode }) {
    const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isMockMode, setIsMockMode] = useState(true);

    useEffect(() => {
        // Check if we should use mock mode (e.g. if firebase config is missing or explicit flag)
        const checkMockMode = () => {
            if (isMockMode) return () => { }; // Skip Firebase if in mock mode
            try {
                if (!auth) throw new Error('No auth');
                // Try to listen to auth state
                const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
                    setFirebaseUser(firebaseUser);
                    if (firebaseUser) {
                        const userData = await getUserData(firebaseUser.uid);
                        if (userData) {
                            const adminUid = process.env.NEXT_PUBLIC_ADMIN_UID;
                            const adminEmails = ['vivekchudasama39@gmail.com'];
                            const role = (firebaseUser.uid === adminUid || (firebaseUser.email && adminEmails.includes(firebaseUser.email))) ? 'admin' : (userData.role || 'user');

                            setUser({
                                uid: firebaseUser.uid,
                                email: firebaseUser.email,
                                displayName: firebaseUser.displayName,
                                photoURL: firebaseUser.photoURL,
                                emailVerified: firebaseUser.emailVerified,
                                role: role,
                                createdAt: userData.createdAt?.toDate() || new Date(),
                                lastActive: userData.lastActive?.toDate() || new Date(),
                                settings: userData.settings || {
                                    defaultMaxTokens: 150,
                                    defaultTemperature: 0.7,
                                    defaultTopP: 0.9,
                                    notifications: true,
                                    theme: 'system',
                                },
                                stats: userData.stats || {
                                    totalChats: 0,
                                    totalMessages: 0,
                                    totalReports: 0,
                                },
                            });
                        }
                    } else {
                        setUser(null);
                    }
                    setLoading(false);
                }, (error) => {
                    console.warn("Firebase Auth Error, switching to Mock Mode:", error);
                    setIsMockMode(true);
                    setLoading(false);
                });
                return unsubscribe;
            } catch (e) {
                console.warn("Firebase not configured, switching to Mock Mode");
                setIsMockMode(true);
                setLoading(false);
                return () => { };
            }
        };

        const unsubscribe = checkMockMode();

        // If in mock mode, load user from local storage
        if (isMockMode) {
            const mockUser = mockAuth.getCurrentUser();
            setUser(mockUser);
            setLoading(false);
        }

        return () => unsubscribe();
    }, [isMockMode]);

    const login = async (email: string) => {
        if (isMockMode) {
            const user = await mockAuth.signIn(email);
            setUser(user);
        }
    };

    const signup = async (email: string, name: string) => {
        if (isMockMode) {
            const user = await mockAuth.signUp(email, name);
            setUser(user);
        }
    };

    const logout = async () => {
        if (isMockMode) {
            await mockAuth.signOut();
            setUser(null);
        } else {
            await auth.signOut();
        }
    };

    const isAdmin = user?.role === 'admin';

    return (
        <AuthContext.Provider value={{ user, firebaseUser, loading, isAdmin, isMockMode, login, signup, logout }}>
            {children}
        </AuthContext.Provider>
    );
}
