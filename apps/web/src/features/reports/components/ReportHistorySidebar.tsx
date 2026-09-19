'use client';

import { FileText, Calendar, Loader2 } from 'lucide-react';
import { formatDate } from '@/shared/lib/i18n/format';
import type { ReportHistoryItem } from '../model/types';

interface Props {
    loading: boolean;
    reports: ReportHistoryItem[];
    language: string;
    onOpen: (report: ReportHistoryItem) => void;
    onNew: () => void;
}

/** Past analyses list with skeleton placeholder (CLS-safe fixed min-height). */
export default function ReportHistorySidebar({ loading, reports, language, onOpen, onNew }: Props) {
    if (loading) {
        return (
            <div className="rep-proc" style={{ textAlign: 'center', minHeight: 240 }} role="status" aria-live="polite">
                <Loader2 className="w-8 h-8 animate-spin mx-auto" style={{ color: 'var(--health-ai-ember-soft)' }} aria-hidden="true" />
                <p className="rep-proc__sub">Loading your past reports…</p>
            </div>
        );
    }
    if (reports.length === 0) {
        return (
            <div className="rep-histempty" style={{ minHeight: 240 }}>
                <span className="rep-histempty__orb" aria-hidden="true">
                    <FileText className="w-8 h-8" />
                </span>
                <h3>No Reports Found</h3>
                <p>You haven&apos;t analyzed any reports yet. Upload a medical report to get started.</p>
                <button type="button" onClick={onNew}>
                    Analyze your first report
                </button>
            </div>
        );
    }
    return (
        <div className="rep-hist">
            {reports.map((report) => (
                <button key={report.$id} type="button" onClick={() => onOpen(report)} className="rep-card">
                    <span className="rep-card__icon" aria-hidden="true">
                        <FileText className="w-6 h-6" />
                    </span>
                    <span className="rep-card__body">
                        <span className="rep-card__title">{report.title}</span>
                        <span className="rep-card__meta">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            {formatDate(report.timestamp ?? '', language)}
                            <span className="rep-card__type">{report.type}</span>
                        </span>
                    </span>
                    <span className="rep-card__go">Open →</span>
                </button>
            ))}
        </div>
    );
}

