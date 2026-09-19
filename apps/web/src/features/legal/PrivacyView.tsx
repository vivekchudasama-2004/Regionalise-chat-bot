import Link from 'next/link';

import { PRIVACY_VERSION as POLICY_VERSION } from '@/shared/lib/legal/consent';
import './legal.css';

const UPDATED = '18 September 2026';

function H({ children }: { children: React.ReactNode }) {
    return <h2 className="legal__h">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
    return <p className="legal__p">{children}</p>;
}

function Li({ children }: { children: React.ReactNode }) {
    return <li className="legal__li">{children}</li>;
}

// COMP-H1 (DPDP/GDPR notice duty): what we collect, why, who processes it,
// how long we keep it, and how you exercise your rights. This page is the
// notice the signup consent checkbox points at (see consent record version).
export default function PrivacyPage() {
    return (
        <main className="legal">
            <div className="legal__inner">
                <Link href="/" className="legal__back">
                    ← Back to Home
                </Link>
                <h1 className="legal__title">
                    Privacy Policy
                </h1>
                <p className="legal__meta">
                    Effective {UPDATED} · Version {POLICY_VERSION}
                </p>
                <hr className="legal__rule" />

                <P>
                    Health AI (&quot;we&quot;) helps you understand health information through AI
                    chat, medical-report analysis, and hospital discovery. Because this involves
                    health-related personal data, this notice explains exactly what we collect,
                    why, who else processes it, how long we keep it, and the rights you hold —
                    including access, correction, and erasure.
                </P>

                <H>1. Data we collect</H>
                <ul className="legal__list">
                    <Li><strong>Account data:</strong> name, email, password (stored hashed by our auth provider — we never see it in plain text).</Li>
                    <Li><strong>Health chats:</strong> messages you send and the AI&apos;s answers, per conversation session.</Li>
                    <Li><strong>Medical reports:</strong> files or text you submit for analysis, plus the structured analysis output. An optional backup copy may be stored in our file bucket.</Li>
                    <Li><strong>Voice data:</strong> short audio clips you record for speech-to-text, and generated speech audio (kept at most 1 hour).</Li>
                    <Li><strong>Location &amp; hospital searches:</strong> coordinates you share and the facilities you look up (kept at most 90 days).</Li>
                    <Li><strong>Technical data:</strong> request logs with an anonymous request ID (never passwords, tokens, or message content).</Li>
                </ul>

                <H>2. Why we use it (purpose limitation)</H>
                <P>
                    Your data is used only to operate the service you asked for: answering health
                    questions, analysing your reports, finding nearby hospitals, keeping your
                    account secure (one-time passcodes, login notifications), and measuring
                    reliability. We do not sell personal data, and we do not use health content
                    for advertising.
                </P>

                <H>3. Who else processes it</H>
                <ul className="legal__list">
                    <Li><strong>Appwrite Cloud</strong> — authentication, databases, file storage.</Li>
                    <Li><strong>NVIDIA NIM / Lightning AI / Google Gemini</strong> — AI inference for chat, report analysis, and translation. Health text you submit is sent to these providers to generate answers.</Li>
                    <Li><strong>Neon Postgres</strong> — outbreak statistics.</Li>
                    <Li><strong>Google Maps / Places</strong> — hospital search (your coordinates go to Google only when you use that feature).</Li>
                </ul>
                <P>
                    Each processor sees only what its task requires. We are pursuing formal data-processing
                    terms with every processor; until then, transfers are limited to the minimum necessary.
                </P>

                <H>4. Consent</H>
                <P>
                    By ticking the consent box at signup you agree to this policy and to the
                    processing described above. Consent is recorded with a timestamp and policy
                    version in your account preferences. You may withdraw consent at any time —
                    withdrawing stops future processing, and deleting your account (Profile →
                    Delete my data, or <Link href="/terms" className="legal__link">Terms §6</Link>) erases
                    your chats, messages, reports, stored report files, and search logs.
                </P>

                <H>5. Retention</H>
                <P>
                    We keep data only as long as needed — see the full schedule in our retention
                    record (chats/reports until you delete them; one-time codes 10 minutes;
                    speech audio 1 hour; search logs 90 days; ingest jobs 1 hour). Expired
                    material is purged automatically; account deletion removes your remaining
                    content including stored files.
                </P>

                <H>6. Your rights</H>
                <ul className="legal__list">
                    <Li><strong>Access:</strong> export everything via <code>GET /api/auth/account/export</code> (signed in).</Li>
                    <Li><strong>Erasure:</strong> delete everything via <code>DELETE /api/auth/account</code> (signed in), or Profile → Delete my data.</Li>
                    <Li><strong>Correction &amp; grievance:</strong> contact us at the address below; we respond to access, correction, and grievance requests as required by law.</Li>
                </ul>

                <H>7. Children</H>
                <P>
                    Health AI is not directed at children under 13, and we do not knowingly
                    collect their data. If you believe a child has provided data, contact us
                    and we will delete it.
                </P>

                <H>8. Medical disclaimer</H>
                <P>
                    Health AI provides general health information, not medical advice, diagnosis,
                    or treatment. Always consult a qualified professional — and in an emergency,
                    call local emergency services immediately.
                </P>

                <H>9. Contact &amp; grievance</H>
                <P>
                    Grievance / Data Protection contact: privacy@health-ai.app (replace with the
                    monitored mailbox before public launch; requests are acknowledged and resolved
                    within statutory timelines). Postal/contact details of the grievance officer
                    will be published here before launch.
                </P>

                <H>10. Changes</H>
                <P>
                    Material changes are announced in-app and bump the version above; continued
                    use after the effective date constitutes acceptance. The signup consent
                    record always cites the version you accepted.
                </P>
            </div>
        </main>
    );
}
