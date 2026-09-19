'use client';

/**
 * ReportsView — thin orchestrator (~140 lines, was 675).
 * State + side-effects live in model/useReportAnalysis;
 * markup lives in components/* (single-responsibility).
 */

import './reports.css';
import './reports-console.css';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/model/auth-context';
import { useLanguage } from '@/features/chat/model/language-context';
import CommandShell from '@/components/navigation/CommandShell';
import { Activity } from 'lucide-react';
import { useReportAnalysis } from './model/useReportAnalysis';
import ReportUploadDropzone from './components/ReportUploadDropzone';
import ReportProcessingState from './components/ReportProcessingState';
import ReportAnalysisCard from './components/ReportAnalysisCard';
import ReportHistorySidebar from './components/ReportHistorySidebar';

export default function ReportsPage() {
    const { user, loading } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();

    const [file, setFile] = useState<File | null>(null);
    const [textInput, setTextInput] = useState('');
    const [inputType, setInputType] = useState<'file' | 'text'>('file');
    const [activeTab, setActiveTab] = useState<'new' | 'history'>('new');

    const {
        analysis, setAnalysis,
        error, storageWarning, setStorageWarning,
        processingStep, setProcessingStep, progress,
        pastReports, loadingHistory, fetchHistory,
        analyze, reset,
    } = useReportAnalysis({
        userUid: user?.uid,
        userLabel: user?.displayName || user?.email || undefined,
        inputType, file, textInput,
    });

    useEffect(() => {
        if (!loading && !user) router.push('/login');
    }, [user, loading, router]);

    useEffect(() => {
        if (activeTab === 'history' && user) fetchHistory();
    }, [activeTab, user, fetchHistory]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            reset();
            setAnalysis(null);
        }
    };

    if (loading) return null;

    const isProcessing = processingStep === 'uploading' || processingStep === 'scanning' || processingStep === 'analyzing';
    const isComplete = processingStep === 'complete' && analysis;

    return (
        <CommandShell
            active="/reports"
            eyebrow="Lab intelligence"
            title={t('reports.title')}
            subtitle={t('reports.subtitle')}
            actions={
                <div className="rep-tabs" role="tablist" aria-label="Report views">
                    {(['new', 'history'] as const).map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab}
                            onClick={() => setActiveTab(tab)}
                            className={activeTab === tab ? 'rep-tabs__btn rep-tabs__btn--active' : 'rep-tabs__btn'}
                        >
                            {tab === 'new' ? 'New Analysis' : 'History'}
                        </button>
                    ))}
                </div>
            }
        >
            {activeTab === 'new' ? (
                <>
                    {isComplete ? (
                        <ReportAnalysisCard
                            analysis={analysis}
                            language={language}
                            onFollowUp={() => router.push('/chat')}
                            onAnalyzeAnother={() => { setAnalysis(null); reset(); }}
                        />
                    ) : (
                        <section className="rep-console" aria-label="Upload a lab report">
                            {processingStep === 'idle' ? (
                                <ReportUploadDropzone
                                    inputType={inputType}
                                    onInputTypeChange={setInputType}
                                    file={file}
                                    onFileChange={handleFileChange}
                                    textInput={textInput}
                                    onTextChange={setTextInput}
                                    onAnalyze={analyze}
                                    t={t}
                                />
                            ) : (
                                <ReportProcessingState step={processingStep} progress={progress} t={t} />
                            )}
                        </section>
                    )}
                </>
            ) : (
                <ReportHistorySidebar
                    loading={loadingHistory}
                    reports={pastReports}
                    language={language}
                    onNew={() => setActiveTab('new')}
                    onOpen={(report) => {
                        setAnalysis(report.analysis ?? null);
                        setActiveTab('new');
                        setProcessingStep('complete');
                    }}
                />
            )}

            {storageWarning && (
                <div className="rep-banner rep-banner--warn" role="status">
                    <Activity className="w-5 h-5" aria-hidden="true" style={{ flexShrink: 0 }} />
                    <p>{storageWarning}</p>
                    <button type="button" onClick={() => setStorageWarning(null)}>Dismiss</button>
                </div>
            )}
            {error && (
                <div className="rep-banner rep-banner--error" role="alert">
                    <Activity className="w-5 h-5" aria-hidden="true" style={{ flexShrink: 0 }} />
                    <p>{error}</p>
                    <button type="button" onClick={reset}>Try again</button>
                </div>
            )}
            {/* Keep hook parity for isProcessing-driven a11y announcements */}
            <span className="sr-only" aria-live="polite">{isProcessing ? `Processing ${Math.round(progress)}%` : ''}</span>
        </CommandShell>
    );
}
