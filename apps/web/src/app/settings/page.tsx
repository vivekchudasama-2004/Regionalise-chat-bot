import { redirect } from 'next/navigation';

// DS-02: /settings merges into /profile (single Profile & Settings destination).
export default function SettingsRedirect() {
    redirect('/profile');
}
