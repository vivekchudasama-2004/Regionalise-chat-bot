'use client';

import { Scan } from 'lucide-react';
import type { ProcessingStep } from '../model/types';

interface Props {
    step: ProcessingStep;
    progress: number;
    t: (key: any, params?: any) => string;
}

/** Scanning/analyzing progress with explicit a11y live region. */
export default function ReportProcessingState({ step, progress, t }: Props) {
    return (
        <div className="rep-proc" aria-live="polite">
            <div className="rep-ring" aria-hidden="true">
                <span className="rep-ring__base" />
                <span className="rep-ring__spin" />
                <span className="rep-ring__icon">
                    <Scan className="w-8 h-8 animate-pulse" />
                </span>
            </div>
            <h3 className="rep-proc__title">
                {step === 'uploading' && t('reports.processing.uploading')}
                {step === 'scanning' && t('reports.processing.scanning')}
                {step === 'analyzing' && t('reports.processing.analyzing')}
            </h3>
            <p className="rep-proc__sub">{t('reports.processing.subtitle')}</p>
            <div className="rep-proc__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                <div className="rep-proc__fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="rep-proc__pct" aria-live="polite">{Math.round(progress)}%</p>
        </div>
    );
}

