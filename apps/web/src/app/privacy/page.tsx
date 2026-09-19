import type { Metadata } from 'next';
import PrivacyPage from '@/features/legal/PrivacyView';

export const metadata: Metadata = {
    title: 'Privacy Policy',
    description:
        'How Health AI collects, uses, retains, and deletes your health data — your rights to access, correct, and erase under applicable data-protection law.',
    alternates: { canonical: 'https://health-ai.app/privacy' },
};

export default PrivacyPage;
