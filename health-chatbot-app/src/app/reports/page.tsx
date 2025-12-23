'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { storage, databases } from '@/lib/appwrite';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import Tesseract from 'tesseract.js';

import {
    Upload, FileText, Activity, Calendar, User as UserIcon,
    Download, Scan, Lock, ArrowRight, Loader2
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { jsPDF } from 'jspdf';
import { ID } from 'appwrite';

const BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'health-app-storage';
const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'health-app-db';
const COLLECTION_ID = process.env.NEXT_PUBLIC_APPWRITE_COLLECTION_ID || 'reports';

export default function ReportsPage() {
    const { user, loading } = useAuth();
    const { t } = useLanguage();
    const [file, setFile] = useState<File | null>(null);
    const [textInput, setTextInput] = useState('');
    const [inputType, setInputType] = useState<'file' | 'text'>('file');
    const [analysis, setAnalysis] = useState<string | null>(null);
    const reportRef = useRef<HTMLDivElement>(null);
    const printRef = useRef<HTMLDivElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [processingStep, setProcessingStep] = useState<'idle' | 'uploading' | 'scanning' | 'analyzing' | 'complete'>('idle');
    const [progress, setProgress] = useState(0);
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
            setError(null);
            setAnalysis(null);
            setProcessingStep('idle');
            setProgress(0);
        }
    };

    const simulateProgress = (start: number, end: number, duration: number) => {
        return new Promise<void>(resolve => {
            const stepTime = 50;
            const steps = duration / stepTime;
            const increment = (end - start) / steps;
            let current = start;
            let count = 0;

            const timer = setInterval(() => {
                current += increment;
                count++;
                setProgress(Math.min(current, end));
                if (count >= steps) {
                    clearInterval(timer);
                    resolve();
                }
            }, stepTime);
        });
    };

    const handleAnalyze = async () => {
        if ((inputType === 'file' && !file) || (inputType === 'text' && !textInput.trim()) || !user) return;

        setProcessingStep('uploading');
        setProgress(0);
        setError(null);

        try {
            let downloadURL = '';
            let contentToAnalyze = inputType === 'text' ? textInput : undefined;

            // 1. Upload File (if applicable)
            if (inputType === 'file' && file) {
                await simulateProgress(0, 15, 1000); // Upload fake progress
                try {
                    const fileUpload = await storage.createFile(BUCKET_ID, ID.unique(), file);
                    const url = storage.getFileView(BUCKET_ID, fileUpload.$id);
                    downloadURL = url.toString();
                } catch (uploadError) {
                    console.error("Storage upload failed (optional)", uploadError);
                    // Continue even if storage fails, we can still analyze
                }

                // 2. OCR if Image
                if (file.type.startsWith('image/')) {
                    setProcessingStep('scanning'); // Helper UI text: "Scanning..."
                    await simulateProgress(15, 30, 500);

                    console.log("Starting Frontend OCR...");
                    const result = await Tesseract.recognize(
                        file,
                        'eng', // Default to English, could make dynamic
                        {
                            logger: m => {
                                if (m.status === 'recognizing text') {
                                    setProgress(30 + (m.progress * 40)); // Map 0-1 to 30-70%
                                }
                            }
                        }
                    );

                    contentToAnalyze = result.data.text;
                    console.log("OCR Complete:", contentToAnalyze.substring(0, 100) + "...");

                    if (!contentToAnalyze || contentToAnalyze.trim().length === 0) {
                        throw new Error("Could not read any text from this image. Please ensure the image is clear.");
                    }

                    // We will send 'text' to backend instead of 'file'
                }
            } else {
                await simulateProgress(0, 30, 500);
            }

            setProcessingStep('analyzing');
            if (inputType === 'file' && !file?.type.startsWith('image/')) {
                await simulateProgress(30, 60, 1500); // Standard progress for PDF/Server side
            } else {
                setProgress(70); // Already at 70% from OCR
            }

            await simulateProgress(Math.max(progress, 70), 90, 2000);

            const token = "user-token-placeholder"; // Auth token logic could be improved

            // Determine what to send to API
            // If we extracted text (OCR) or user typed text, send 'text'.
            // If it's a PDF, send 'file'.

            const apiPayload: any = {};
            if (contentToAnalyze) {
                apiPayload.text = contentToAnalyze;
            } else if (inputType === 'file' && file) {
                apiPayload.file = file;
            }

            const response = await apiClient.analyzeReport(apiPayload, token);

            if (response.success && response.analysis) {
                setAnalysis(response.analysis);

                // Save Result to DB
                try {
                    const reportId = Math.floor(Math.random() * 1000000); // Simple ID generation
                    await databases.createDocument(
                        DATABASE_ID,
                        COLLECTION_ID,
                        ID.unique(),
                        {
                            userId: user.uid,
                            fileUrl: downloadURL,
                            analysis: response.analysis,
                            type: inputType,
                            title: file ? file.name : 'Text Analysis',
                            timestamp: new Date().toISOString(),
                            // Required Schema Fields (excluding reportType)
                            reportId: reportId,
                            status: 'pending',     // Default enum value
                            submittedBy: reportId, // Using reportId as placeholder for integer ID
                            description: 'Medical Report Analysis',
                            resolvedBy: null,
                            relatedChatId: null
                        }
                    );
                } catch (dbError) {
                    console.error("Failed to save report to history", dbError);
                }

            } else {
                throw new Error(response.error || 'Failed to analyze report');
            }

            setProcessingStep('complete');
            setProgress(100);

            if (user) {
                AnalyticsService.logEvent('Report Uploaded', user.displayName || user.email || 'User', 'info');
                AnalyticsService.incrementStat('totalReports');
            }

        } catch (err: any) {
            console.error('Error processing report:', err);
            setError(err.message || 'Failed to process report. Please try again.');
            setProcessingStep('idle');
            setProgress(0);
        }
    };

    if (loading) return null;

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] font-sans text-foreground transition-colors duration-500">
            <Sidebar />

            <main className="lg:pl-64 min-h-screen relative overflow-hidden bg-grid-pattern">
                {/* Header */}
                <header className="px-6 lg:px-8 py-5 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 sticky top-0 z-20">
                    <div className="max-w-5xl mx-auto">
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
                            <FileText className="w-5 h-5 text-purple-500 dark:text-purple-400" />
                            {t('reports.title')}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('reports.subtitle')}</p>
                    </div>
                </header>

                <div className="max-w-5xl mx-auto p-6 lg:p-8 space-y-8">
                    {processingStep === 'complete' && analysis ? (
                        // Result View
                        <div className="glass-card stat-card-purple p-0 overflow-hidden">
                            {/* Action Bar */}
                            <div className="bg-slate-50/50 dark:bg-white/[0.02] border-b border-slate-200 dark:border-white/5 p-4 flex justify-between items-center">
                                <h2 className="text-lg font-bold text-slate-800 dark:text-white px-2">Analysis Result</h2>
                                <button
                                    onClick={() => {
                                        if (!printRef.current) return;
                                        const doc = new jsPDF({
                                            unit: 'pt',
                                            format: 'a4'
                                        });
                                        doc.html(printRef.current, {
                                            callback: function (pdf) {
                                                pdf.save('health-report-analysis.pdf');
                                            },
                                            x: 20,
                                            y: 20,
                                            width: 555,
                                            windowWidth: 800
                                        });
                                    }}
                                    className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-white/10 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/10 transition-colors shadow-sm"
                                >
                                    <Download className="w-4 h-4" />
                                    Download PDF
                                </button>
                            </div>

                            <div className="p-6 lg:p-8 space-y-8 relative">
                                <div className="max-w-none" ref={reportRef}>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            h1: ({ node, ...props }) => <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-4 pb-2 border-b border-slate-200 dark:border-white/10" {...props} />,
                                            h2: ({ node, ...props }) => <h2 className="text-xl font-semibold text-purple-600 dark:text-purple-400 mt-6 mb-3 flex items-center gap-2" {...props} />,
                                            h3: ({ node, ...props }) => <h3 className="text-lg font-medium text-blue-600 dark:text-blue-400 mt-4 mb-2" {...props} />,
                                            p: ({ node, ...props }) => <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-4" {...props} />,
                                            ul: ({ node, ...props }) => <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300 mb-4 ml-2" {...props} />,
                                            ol: ({ node, ...props }) => <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 mb-4 ml-2" {...props} />,
                                            li: ({ node, ...props }) => <li className="pl-1" {...props} />,
                                            strong: ({ node, ...props }) => <strong className="font-semibold text-slate-800 dark:text-white bg-slate-100 dark:bg-white/5 px-1 py-0.5 rounded" {...props} />,
                                            blockquote: ({ node, ...props }) => (
                                                <blockquote className="border-l-4 border-amber-400 bg-amber-50 dark:bg-amber-500/10 p-4 my-4 rounded-r-lg">
                                                    <p className="text-amber-700 dark:text-amber-200 m-0 font-medium italic">{props.children}</p>
                                                </blockquote>
                                            ),
                                            table: ({ node, ...props }) => (
                                                <div className="overflow-x-auto my-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm">
                                                    <table className="w-full text-left text-sm" {...props} />
                                                </div>
                                            ),
                                            thead: ({ node, ...props }) => <thead className="bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 font-semibold" {...props} />,
                                            tbody: ({ node, ...props }) => <tbody className="divide-y divide-slate-200 dark:divide-white/5 bg-white dark:bg-transparent" {...props} />,
                                            tr: ({ node, ...props }) => <tr className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors" {...props} />,
                                            th: ({ node, ...props }) => <th className="px-4 py-3 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400" {...props} />,
                                            td: ({ node, ...props }) => <td className="px-4 py-3 text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-white/5 last:border-r-0" {...props} />,
                                            code: ({ node, ...props }) => <code className="bg-slate-100 dark:bg-black/30 px-1.5 py-0.5 rounded text-pink-500 dark:text-pink-400 font-mono text-sm" {...props} />,
                                        }}
                                    >
                                        {typeof analysis === 'string' ? analysis : JSON.stringify(analysis, null, 2)}
                                    </ReactMarkdown>
                                </div>

                                {/* Hidden Print Version (Same as before, keep light for printing) */}
                                <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', width: '750px', backgroundColor: 'white', padding: '40px', color: 'black' }} ref={printRef}>
                                    {/* Print styles remain static light mode */}
                                    <div className="mb-6 border-b pb-4">
                                        <h1 className="text-3xl font-bold text-slate-900">Medical Analysis Report</h1>
                                        <p className="text-sm text-slate-500 mt-2">Generated by Health AI Assistant • {new Date().toLocaleDateString()}</p>
                                    </div>
                                    <div className="prose max-w-none text-slate-900">
                                        <ReactMarkdown
                                            remarkPlugins={[remarkGfm]}
                                            components={{
                                                h1: ({ node, ...props }) => <h1 className="text-2xl font-bold text-slate-900 mb-4 pb-2 border-b border-slate-200" {...props} />,
                                                h2: ({ node, ...props }) => <h2 className="text-xl font-semibold text-indigo-700 mt-6 mb-3" {...props} />,
                                                h3: ({ node, ...props }) => <h3 className="text-lg font-medium text-slate-800 mt-4 mb-2" {...props} />,
                                                p: ({ node, ...props }) => <p className="text-slate-700 leading-relaxed mb-4 text-justify" {...props} />,
                                                ul: ({ node, ...props }) => <ul className="list-disc list-inside space-y-1 text-slate-700 mb-4 ml-2" {...props} />,
                                                ol: ({ node, ...props }) => <ol className="list-decimal list-inside space-y-1 text-slate-700 mb-4 ml-2" {...props} />,
                                                strong: ({ node, ...props }) => <strong className="font-semibold text-slate-900" {...props} />,
                                                blockquote: ({ node, ...props }) => (
                                                    <blockquote className="border-l-4 border-amber-50 p-4 my-4">
                                                        <p className="text-amber-900 m-0 font-medium italic">{props.children}</p>
                                                    </blockquote>
                                                ),
                                                table: ({ node, ...props }) => (
                                                    <table className="w-full text-left text-sm border-collapse border border-slate-200 my-6" {...props} />
                                                ),
                                                thead: ({ node, ...props }) => <thead className="bg-slate-50 text-slate-900 font-semibold" {...props} />,
                                                tbody: ({ node, ...props }) => <tbody className="divide-y divide-slate-200" {...props} />,
                                                tr: ({ node, ...props }) => <tr className="hover:bg-slate-50" {...props} />,
                                                th: ({ node, ...props }) => <th className="px-4 py-2 border border-slate-200 bg-slate-100" {...props} />,
                                                td: ({ node, ...props }) => <td className="px-4 py-2 border border-slate-200" {...props} />,
                                            }}
                                        >
                                            {typeof analysis === 'string' ? analysis : JSON.stringify(analysis, null, 2)}
                                        </ReactMarkdown>
                                    </div>
                                    <div className="mt-8 pt-4 border-t border-slate-200 text-center text-xs text-slate-400">
                                        <p>Disclaimer: This is an AI-generated analysis. Please consult a doctor for a definitive diagnosis.</p>
                                    </div>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-4 p-6 border-t border-slate-200 dark:border-white/5 mx-6 lg:mx-8">
                                <button onClick={() => router.push('/chat')} className="flex-1 btn-gradient-primary text-white shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30">
                                    <span className="flex items-center justify-center gap-2">Follow-up in Chat <ArrowRight className="w-4 h-4" /></span>
                                </button>
                                <button onClick={() => { setAnalysis(null); setProcessingStep('idle'); }} className="flex-1 py-3 bg-white dark:bg-white/5 text-slate-700 dark:text-white font-medium hover:bg-slate-50 dark:hover:bg-white/10 transition-colors border border-slate-200 dark:border-white/10 rounded-xl">
                                    Analyze Another
                                </button>
                            </div>
                        </div>
                    ) : (
                        // Upload View
                        <div className="glass-card stat-card-purple p-8 lg:p-16 text-center max-w-3xl mx-auto backdrop-blur-md">
                            {processingStep === 'idle' ? (
                                <div>
                                    {/* Input Type Toggle */}
                                    <div className="flex justify-center mb-10">
                                        <div className="bg-slate-100 dark:bg-white/5 p-1.5 inline-flex rounded-2xl border border-slate-200 dark:border-white/5">
                                            <button
                                                onClick={() => setInputType('file')}
                                                className={`px-6 py-2.5 rounded-xl text-sm font-medium transition-all ${inputType === 'file' ? 'bg-white dark:bg-white/10 text-purple-600 dark:text-purple-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                                            >
                                                <span>{t('reports.upload.toggle.file')}</span>
                                            </button>
                                            <button
                                                onClick={() => setInputType('text')}
                                                className={`px-6 py-2.5 rounded-xl text-sm font-medium transition-all ${inputType === 'text' ? 'bg-white dark:bg-white/10 text-purple-600 dark:text-purple-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                                            >
                                                <span>{t('reports.upload.toggle.text')}</span>
                                            </button>
                                        </div>
                                    </div>

                                    {inputType === 'file' ? (
                                        <div className="max-w-lg mx-auto">
                                            <label
                                                htmlFor="file-upload"
                                                className="flex flex-col items-center justify-center w-full h-64 
                                                    border-2 border-dashed border-slate-300 dark:border-white/10 
                                                    rounded-2xl bg-slate-50/50 dark:bg-white/[0.02]
                                                    hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-white/[0.05]
                                                    transition-all cursor-pointer group"
                                            >
                                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500/10 to-blue-500/10 border border-purple-500/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform shadow-inner">
                                                        <Upload className="w-8 h-8 text-purple-500 dark:text-purple-400" />
                                                    </div>
                                                    <p className="mb-2 text-lg font-medium text-slate-800 dark:text-white">
                                                        {t('reports.upload.dropzone.main')}
                                                    </p>
                                                    <p className="text-sm text-slate-500 dark:text-slate-400">{t('reports.upload.dropzone.sub')}</p>
                                                </div>
                                                <input id="file-upload" type="file" className="hidden" onChange={handleFileChange} accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" />
                                            </label>
                                            {file && (
                                                <div className="mt-6 flex items-center justify-center gap-2 text-sm text-purple-600 dark:text-purple-400 font-medium bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20 py-2.5 px-6 rounded-xl shadow-sm">
                                                    <FileText className="w-4 h-4" />
                                                    {file.name}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="max-w-lg mx-auto">
                                            <textarea
                                                value={textInput}
                                                onChange={(e) => setTextInput(e.target.value)}
                                                placeholder={t('reports.upload.text_placeholder')}
                                                className="w-full h-64 p-6 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-2xl text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500/50 outline-none transition-all font-mono text-sm resize-none"
                                            ></textarea>
                                        </div>
                                    )}

                                    <div className="mt-10">
                                        <button
                                            onClick={handleAnalyze}
                                            disabled={inputType === 'file' ? !file : !textInput.trim()}
                                            className="px-8 py-3 bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-xl font-semibold shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
                                        >
                                            <span>{t('reports.upload.analyze_button')}</span>
                                        </button>
                                        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                                            <Lock className="w-3 h-3" />
                                            {t('reports.upload.security')}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                // Processing State
                                <div className="py-12">
                                    <div className="relative w-24 h-24 mx-auto mb-8">
                                        <div className="absolute inset-0 border-4 border-slate-100 dark:border-white/5 rounded-full"></div>
                                        <div className="absolute inset-0 border-4 border-purple-500 dark:border-purple-400 rounded-full border-t-transparent animate-spin"></div>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <Scan className="w-8 h-8 text-purple-500 dark:text-purple-400 animate-pulse" />
                                        </div>
                                    </div>
                                    <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight">
                                        {processingStep === 'uploading' && t('reports.processing.uploading')}
                                        {processingStep === 'scanning' && t('reports.processing.scanning')}
                                        {processingStep === 'analyzing' && t('reports.processing.analyzing')}
                                    </h3>
                                    <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-md mx-auto">
                                        {t('reports.processing.subtitle')}
                                    </p>
                                    <div className="w-64 h-1.5 bg-slate-100 dark:bg-white/10 rounded-full mx-auto overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-300 rounded-full"
                                            style={{ width: `${progress}%` }}
                                        ></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
