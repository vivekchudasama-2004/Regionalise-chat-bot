import type { Metadata } from 'next';
import TermsPage from '@/features/legal/TermsView';

export const metadata: Metadata = {
    title: 'Terms of Service',
    description:
        'The rules for using Health AI: acceptable use, medical-information limits, accounts, and liability.',
    alternates: { canonical: 'https://health-ai.app/terms' },
};

export default TermsPage;
