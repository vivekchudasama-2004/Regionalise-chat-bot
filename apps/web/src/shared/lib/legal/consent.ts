// Shared legal-consent record (COMP-H1, DPDP/GDPR consent duty).
//
// Single source for the policy versions the signup checkbox accepts and the
// consent evidence stored in the user's Appwrite prefs:
//   prefs.consent = { version, policy, terms, scope, at }
//
// Bump CONSENT_VERSION whenever privacy-v* or terms-v* changes; the signup
// screen, the Privacy page, and the Profile consent panel all read from here
// so they can never disagree about what "current" means.
export const PRIVACY_VERSION = 'privacy-v1-2026-09-18';
export const TERMS_VERSION = 'terms-v1-2026-09-18';
export const CONSENT_VERSION = 'consent-v1-2026-09-18';

export const CONSENT_SCOPE = [
    'health-chat',
    'report-analysis',
    'hospital-search',
] as const;

export interface ConsentRecord {
    version: string;
    policy: string;
    terms: string;
    scope: string[];
    at: string;
}

export function buildConsentRecord(now: Date = new Date()): ConsentRecord {
    return {
        version: CONSENT_VERSION,
        policy: PRIVACY_VERSION,
        terms: TERMS_VERSION,
        scope: [...CONSENT_SCOPE],
        at: now.toISOString(),
    };
}

/** True when stored prefs carry a current-version consent record. */
export function hasCurrentConsent(prefs: Record<string, unknown> | undefined): boolean {
    const c = prefs?.consent as Partial<ConsentRecord> | undefined;
    return !!c && c.version === CONSENT_VERSION;
}
