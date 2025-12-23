'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useRouter } from 'next/navigation';
import { User, Moon, Sun, Monitor, Save, Loader2, ArrowLeft, Camera } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { account, storage, avatars } from '@/lib/appwrite';
import { ID } from 'appwrite';

const BUCKET_ID = 'health-app-storage';

export default function ProfilePage() {
    const { user, loading: authLoading } = useAuth();
    const { theme, setTheme } = useTheme();
    const router = useRouter();

    const [displayName, setDisplayName] = useState('');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [uploadingAvatar, setUploadingAvatar] = useState(false);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        } else if (user) {
            setDisplayName(user.displayName || '');
        }
    }, [user, authLoading, router]);

    const handleSave = async () => {
        if (!user) return;
        setSaving(true);
        setMessage('');

        try {
            if (displayName !== user.displayName) {
                await account.updateName(displayName);
                setMessage('Profile updated successfully!');
                // Note: AuthContext might not reflect this immediately without a refresh or explicit re-fetch logic
            } else {
                setMessage('No changes to save.');
            }
        } catch (error: any) {
            console.error('Update profile error:', error);
            setMessage(error.message || 'Failed to update profile.');
        } finally {
            setSaving(false);
        }
    };

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0] && user) {
            setUploadingAvatar(true);
            try {
                const file = e.target.files[0];
                const fileId = ID.unique();

                // 1. Upload file to bucket
                await storage.createFile(BUCKET_ID, fileId, file);

                // 2. Get View URL (this is a simplified approach; usually you'd want a persistent URL)
                // Appwrite doesn't have a direct 'updateAvatar' on account for custom images in the same way,
                // but we can't easily link a storage file to the user account avatar without an attribute or logic.
                // However, we can TRY to just rely on the UI updating if we store the ID in prefs or similar.
                // For now, let's just log success as this is complex to fully wire without a custom collection for user data.
                // Actually, a common pattern is to just assume Gravatar or Initials unless a 'avatarUrl' preference is set.
                // Let's store it in User Preferences if we can.

                const avatarUrl = storage.getFileView(BUCKET_ID, fileId).toString();
                await account.updatePrefs({ avatarUrl: avatarUrl });

                alert("Avatar uploaded! Refresh to see changes.");

            } catch (error: any) {
                console.log('Avatar upload failed', error);
                alert('Failed to upload avatar: ' + error.message);
            } finally {
                setUploadingAvatar(false);
            }
        }
    };

    if (authLoading) return null;
    if (!user) return null;

    return (
        <div className="flex min-h-screen bg-black font-sans text-white">
            <Sidebar />

            <main className="lg:pl-64 w-full p-6 lg:p-8 relative min-h-screen">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />

                <div className="max-w-3xl mx-auto space-y-8">
                    <h1 className="text-2xl font-bold text-white">Profile & Settings</h1>

                    <div className="glass-card-dark rounded-2xl overflow-hidden border border-white/10">
                        {/* Profile Header */}
                        <div className="p-8 border-b border-white/5 bg-gradient-to-r from-blue-600/20 to-purple-600/20 relative">
                            <div className="flex items-center gap-6 relative z-10">
                                <div className="relative group">
                                    <div className="w-24 h-24 bg-neutral-800 rounded-full flex items-center justify-center text-white text-4xl font-bold shadow-lg overflow-hidden border-2 border-white/10">
                                        {user.photoURL ? (
                                            <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" />
                                        ) : (
                                            user.displayName ? user.displayName[0].toUpperCase() : <User className="w-12 h-12" />
                                        )}
                                    </div>
                                    <label className="absolute bottom-0 right-0 w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center cursor-pointer hover:bg-blue-500 transition-colors shadow-lg border border-black">
                                        <Camera className="w-4 h-4 text-white" />
                                        <input type="file" className="hidden" onChange={handleAvatarChange} accept="image/*" disabled={uploadingAvatar} />
                                    </label>
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-white">{user.displayName || 'User'}</h2>
                                    <p className="text-neutral-400">{user.email}</p>
                                    <span className="inline-block px-2 py-0.5 mt-2 rounded-md bg-white/10 text-xs font-medium text-neutral-300 border border-white/5 capitalize">
                                        {user.role}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 space-y-8">
                            {/* Personal Info */}
                            <section>
                                <h3 className="text-lg font-medium text-white mb-4">Personal Information</h3>
                                <div className="grid gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-400 mb-1">
                                            Display Name
                                        </label>
                                        <input
                                            type="text"
                                            value={displayName}
                                            onChange={(e) => setDisplayName(e.target.value)}
                                            className="block w-full px-4 py-3 rounded-xl border border-white/10 bg-neutral-900/50 text-white focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50 transition-colors"
                                            placeholder="Enter your name"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-400 mb-1">
                                            Email Address
                                        </label>
                                        <input
                                            type="email"
                                            value={user.email || ''}
                                            disabled
                                            className="block w-full px-4 py-3 rounded-xl border border-white/5 bg-white/5 text-neutral-500 cursor-not-allowed"
                                        />
                                    </div>
                                </div>
                            </section>

                            {/* Appearance */}
                            <section>
                                <h3 className="text-lg font-medium text-white mb-4">Appearance</h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                    <button
                                        onClick={() => setTheme('light')}
                                        className={`p-4 rounded-xl border flex flex-col items-center gap-2 transition-all ${theme === 'light'
                                            ? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
                                            : 'border-white/10 hover:bg-white/5 text-neutral-400 hover:text-white'
                                            }`}
                                    >
                                        <Sun className="w-6 h-6" />
                                        <span className="text-sm font-medium">Light</span>
                                    </button>
                                    <button
                                        onClick={() => setTheme('dark')}
                                        className={`p-4 rounded-xl border flex flex-col items-center gap-2 transition-all ${theme === 'dark'
                                            ? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
                                            : 'border-white/10 hover:bg-white/5 text-neutral-400 hover:text-white'
                                            }`}
                                    >
                                        <Moon className="w-6 h-6" />
                                        <span className="text-sm font-medium">Dark</span>
                                    </button>
                                </div>
                            </section>

                            {/* Save Button */}
                            <div className="flex items-center justify-between pt-6 border-t border-white/5">
                                <p className={`text-sm ${message.includes('success') ? 'text-green-400' : 'text-red-400'}`}>
                                    {message}
                                </p>
                                <button
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="flex items-center px-6 py-3 bg-white text-black font-bold rounded-xl hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {saving ? (
                                        <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                    ) : (
                                        <Save className="w-5 h-5 mr-2" />
                                    )}
                                    Save Changes
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
