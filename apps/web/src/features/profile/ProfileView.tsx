'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/features/auth/model/auth-context';
import { useTheme } from '@/components/providers/theme-context';
import { useLanguage } from '@/features/chat/model/language-context';
import { LANGUAGES, Language } from '@/shared/lib/i18n/translations';
import type { TranslationKey } from '@/shared/lib/i18n/translations';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { hasCurrentConsent, buildConsentRecord } from '@/shared/lib/legal/consent';
import { authedFetch } from '@/shared/lib/api/auth';
import Image from 'next/image';
import { User, Moon, Sun, Save, Loader2, Camera, Globe, Check, Palette, Eye, Shield } from 'lucide-react';
import CommandShell from '@/components/navigation/CommandShell';
import './profile-console.css';
import { account, storage } from '@/shared/lib/appwrite/client';
import { ID } from 'appwrite';
import { useAccessibility } from '@/components/providers/AccessibilityProvider';
import toast from 'react-hot-toast';

const BUCKET_ID = 'health-app-storage';

/**
 * Unified selector card (PG-06): language options and theme options share
 * this single selected/unselected pattern — 48px touch target, aria-pressed,
 * theme-aware in both states.
 */
function SelectCard({
    selected,
    onSelect,
    label,
    icon,
    check = true,
}: {
    selected: boolean;
    onSelect: () => void;
    label: string;
    icon: React.ReactNode;
    check?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            className={selected ? 'prof-pick prof-pick--on' : 'prof-pick'}
        >
            <span className="flex items-center gap-2 min-w-0">
                {icon}
                <span className="truncate">{label}</span>
            </span>
            {check && selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
        </button>
    );
}

export default function ProfilePage() {
    const { user, loading: authLoading, updatePreferences, logout } = useAuth();
    const { theme, setTheme } = useTheme();
    const { language, setLanguage, t } = useLanguage();
    const { highContrast, toggleHighContrast, reducedMotion, toggleReducedMotion } = useAccessibility();
    const router = useRouter();

    const [displayName, setDisplayName] = useState('');
    const [selectedLang, setSelectedLang] = useState<Language>('en-US');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    // Two-step inline confirm for account erasure (no window.confirm()).
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [erasing, setErasing] = useState(false);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        } else if (user) {
            setDisplayName(user.displayName || '');
            setSelectedLang(language);
        }
    }, [user, authLoading, router, language]);

    const handleSave = async () => {
        if (!user) return;
        const cleanName = displayName.trim();
        if (cleanName.length < 1 || cleanName.length > 100) {
            const msg = 'Display name must be 1–100 characters.';
            setMessage(msg);
            toast.error(msg);
            return;
        }
        setSaving(true);
        setMessage('');

        try {
            let changesMade = false;

            // Update Display Name (trimmed, length-checked)
            if (cleanName !== (user.displayName || '')) {
                await account.updateName(cleanName);
                changesMade = true;
            }

            // Update Language Preference
            if (selectedLang !== user.prefs?.language) {
                await updatePreferences({ language: selectedLang });
                setLanguage(selectedLang); // Update context immediately
                changesMade = true;
            }

            if (changesMade) {
                setMessage(t('settings.success'));
                toast.success(t('settings.success'));
            } else {
                setMessage(t('settings.no_changes'));
            }
        } catch (error: unknown) {
            console.error('Update profile error:', error);
            const message = error instanceof Error ? error.message : undefined;
            const fallback = message || 'Failed to update profile.';
            setMessage(fallback);
            toast.error(fallback);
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

                await storage.createFile(BUCKET_ID, fileId, file);
                const avatarUrl = storage.getFileView(BUCKET_ID, fileId).toString();
                await account.updatePrefs({ avatarUrl: avatarUrl });

                setMessage(t('settings.success'));
                toast.success(t('settings.success'));

            } catch (error: unknown) {
                console.log('Avatar upload failed', error);
                const message = error instanceof Error ? error.message : undefined;
                const fallback = message ? `Failed to upload avatar: ${message}` : 'Failed to upload avatar.';
                setMessage(fallback);
                toast.error(fallback);
            } finally {
                setUploadingAvatar(false);
            }
        }
    };

    // COMP-H1/H3: consent evidence, self-service export, and two-step erasure.
    const consentRecord = (user?.prefs?.consent ?? null) as {
        version?: string;
        at?: string;
    } | null;
    const consentCurrent = hasCurrentConsent(user?.prefs);

    const handleReaccept = async () => {
        try {
            await updatePreferences({ consent: buildConsentRecord() });
            toast.success('Consent recorded. Thank you.');
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Failed to record consent.');
        }
    };

    const handleExport = async () => {
        try {
            const res = await authedFetch('/api/auth/account/export');
            if (!res.ok) throw new Error('Export failed');
            const data = await res.json();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'health-ai-export.json';
            a.click();
            URL.revokeObjectURL(url);
            toast.success('Your data export downloaded.');
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Export failed.');
        }
    };

    const handleDeleteAccount = async () => {
        if (!confirmingDelete) {
            setConfirmingDelete(true);
            return;
        }
        setErasing(true);
        try {
            const res = await authedFetch('/api/auth/account', { method: 'DELETE' });
            if (!res.ok) throw new Error('Deletion failed');
            toast.success('Your data was deleted. Signing you out.');
            await logout();
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Deletion failed.');
            setConfirmingDelete(false);
        } finally {
            setErasing(false);
        }
    };

    if (authLoading) return null;
    if (!user) return null;

    const saveButton = (
        <button
            onClick={handleSave}
            disabled={saving}
            className="cmd-cta"
        >
            {saving ? (
                <Loader2 className="cmd-cta__icon animate-spin" aria-hidden="true" />
            ) : (
                <Save className="cmd-cta__icon" aria-hidden="true" />
            )}
            {t('settings.save')}
        </button>
    );

    return (
        <CommandShell
            active="/profile"
            eyebrow="Account"
            title={t('settings.title')}
            subtitle="Manage your identity, language, appearance and privacy."
            actions={saveButton}
        >
            {/* Identity hero */}
            <section className="prof-hero" aria-label="Profile identity">
                <div className="prof-avatar">
                    <div className="prof-avatar__face">
                        {user.photoURL ? (
                            <Image src={user.photoURL} alt={user.displayName || 'User'} width={88} height={88} />
                        ) : (
                            user.displayName ? user.displayName[0].toUpperCase() : <User className="w-10 h-10" aria-hidden="true" />
                        )}
                    </div>
                    <label className="prof-avatar__cam">
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        <input type="file" className="hidden" onChange={handleAvatarChange} accept="image/*" disabled={uploadingAvatar} aria-label="Upload avatar" />
                    </label>
                </div>
                <div style={{ minWidth: 0 }}>
                    <h2 className="prof-hero__name">{user.displayName || 'User'}</h2>
                    <p className="prof-hero__email">{user.email}</p>
                    <span className="prof-hero__role">{user.role}</span>
                </div>
            </section>

            {message && (
                <p role="status" className="prof-status" style={{ color: 'var(--health-ai-ember-deep)' }}>
                    {message}
                </p>
            )}

            {/* Personal Info */}
            <section className="prof-sec" aria-label={t('settings.personal_info')}>
                <h3 className="prof-sec__title">
                    <User aria-hidden="true" />
                    {t('settings.personal_info')}
                </h3>
                <div className="prof-grid">
                    <div>
                        <label className="prof-label" htmlFor="prof-name">
                            {t('settings.display_name')}
                        </label>
                        <input
                            id="prof-name"
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="prof-input"
                            placeholder="Enter your name"
                        />
                    </div>
                    <div>
                        <label className="prof-label" htmlFor="prof-email">
                            {t('settings.email')}
                        </label>
                        <input
                            id="prof-email"
                            type="email"
                            value={user.email || ''}
                            disabled
                            className="prof-input"
                        />
                    </div>
                </div>
            </section>

            {/* Language */}
            <section className="prof-sec" aria-label={t('settings.language')}>
                <h3 className="prof-sec__title">
                    <Globe aria-hidden="true" />
                    {t('settings.language')}
                </h3>
                <div className="prof-grid prof-grid--3">
                    {LANGUAGES.map((langKey) => (
                        <SelectCard
                            key={langKey}
                            selected={selectedLang === langKey}
                            onSelect={() => setSelectedLang(langKey as Language)}
                            label={t(`lang.${langKey}` as TranslationKey)}
                            icon={<Globe className="w-4 h-4 shrink-0" aria-hidden="true" />}
                        />
                    ))}
                </div>
            </section>

            {/* Appearance */}
            <section className="prof-sec" aria-label={t('settings.appearance')}>
                <h3 className="prof-sec__title">
                    <Palette aria-hidden="true" />
                    {t('settings.appearance')}
                </h3>
                <div className="prof-grid prof-grid--2">
                    <SelectCard
                        selected={theme === 'light'}
                        onSelect={() => setTheme('light')}
                        label={t('settings.theme.light')}
                        icon={<Sun className="w-5 h-5 shrink-0" aria-hidden="true" />}
                        check={false}
                    />
                    <SelectCard
                        selected={theme === 'dark'}
                        onSelect={() => setTheme('dark')}
                        label={t('settings.theme.dark')}
                        icon={<Moon className="w-5 h-5 shrink-0" aria-hidden="true" />}
                        check={false}
                    />
                </div>
            </section>

            {/* Accessibility */}
            <section className="prof-sec" aria-label="Accessibility">
                <h3 className="prof-sec__title">
                    <Eye aria-hidden="true" />
                    Accessibility
                </h3>
                <div className="prof-switchrow">
                    <div>
                        <p className="prof-switchrow__title">High Contrast Mode</p>
                        <p className="prof-switchrow__sub">Increase color contrast for better visibility</p>
                    </div>
                    <button
                        onClick={toggleHighContrast}
                        className={highContrast ? 'prof-switch prof-switch--on' : 'prof-switch'}
                        role="switch"
                        aria-checked={highContrast}
                        aria-label="Toggle high contrast mode"
                    >
                        <span className="prof-switch__knob" />
                    </button>
                </div>
                <div className="prof-switchrow">
                    <div>
                        <p className="prof-switchrow__title">Reduced Motion</p>
                        <p className="prof-switchrow__sub">Minimize animations and transitions</p>
                    </div>
                    <button
                        onClick={toggleReducedMotion}
                        className={reducedMotion ? 'prof-switch prof-switch--on' : 'prof-switch'}
                        role="switch"
                        aria-checked={reducedMotion}
                        aria-label="Toggle reduced motion"
                    >
                        <span className="prof-switch__knob" />
                    </button>
                </div>
            </section>

            {/* Privacy & consent */}
            <section className="prof-sec" aria-label="Privacy and consent">
                <h3 className="prof-sec__title">
                    <Shield aria-hidden="true" />
                    Privacy &amp; consent
                </h3>
                <div className="prof-consent">
                    <div>
                        <p className="prof-consent__state">
                            {consentCurrent ? 'Consent on file' : 'Consent not recorded'}
                        </p>
                        <p className="prof-consent__meta">
                            {consentRecord?.at
                                ? `Accepted ${new Date(consentRecord.at).toLocaleDateString()} · ${consentRecord.version ?? 'unknown version'}`
                                : 'Your acceptance of the Privacy Policy and Terms will be recorded here.'}
                        </p>
                    </div>
                    {!consentCurrent && (
                        <div>
                            <button
                                type="button"
                                onClick={() => void handleReaccept()}
                                className="prof-btn prof-btn--ember"
                            >
                                Accept
                            </button>
                        </div>
                    )}
                    <p className="prof-consent__meta">
                        <Link href="/privacy" className="authconsole__link">
                            Privacy Policy
                        </Link>
                        {' · '}
                        <Link href="/terms" className="authconsole__link">
                            Terms of Service
                        </Link>
                    </p>
                    <div className="prof-btnrow">
                        <button
                            type="button"
                            onClick={() => void handleExport()}
                            className="prof-btn"
                        >
                            Export my data
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleDeleteAccount()}
                            disabled={erasing}
                            className={confirmingDelete ? 'prof-btn prof-btn--danger-solid' : 'prof-btn prof-btn--danger'}
                        >
                            {erasing
                                ? 'Deleting…'
                                : confirmingDelete
                                  ? 'Click again to confirm deletion'
                                  : 'Delete my data'}
                        </button>
                        {confirmingDelete && !erasing && (
                            <button
                                type="button"
                                onClick={() => setConfirmingDelete(false)}
                                className="prof-btn"
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* Bottom save (mirrors header action for long scrolls) */}
            <section className="prof-sec" aria-label="Save changes">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <p role="status" className="prof-status" style={{ margin: 0 }}>
                        {message}
                    </p>
                    {saveButton}
                </div>
            </section>
        </CommandShell>
    );
}
