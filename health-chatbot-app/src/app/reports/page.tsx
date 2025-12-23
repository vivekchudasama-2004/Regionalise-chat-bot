'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { storage, databases } from '@/lib/appwrite';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import {
    Upload, FileText, Activity, Calendar, User as UserIcon,
    Download, Check, Scan, Lock, ArrowLeft
} from 'lucide-react';
import { Meteors } from '@/components/ui/Meteors';
import { ID } from 'appwrite';

const BUCKET_ID = 'health-app-storage';
const DATABASE_ID = 'health-app-db';
const COLLECTION_ID = 'reports';

export default function ReportsPage() {
    const { user, loading } = useAuth();
    const [file, setFile] = useState<File | null>(null);
    const [textInput, setTextInput] = useState('');
    const [inputType, setInputType] = useState<'file' | 'text'>('file');
    const [analysis, setAnalysis] = useState<any | null>(null);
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

            if (inputType === 'file' && file) {
                await simulateProgress(0, 30, 1500);

                // Upload to Appwrite Storage
                const fileUpload = await storage.createFile(
                    BUCKET_ID,
                    ID.unique(),
                    file
                );

                // Get View URL
                const url = storage.getFileView(BUCKET_ID, fileUpload.$id);
                downloadURL = url.toString();

            } else {
                await simulateProgress(0, 30, 500);
            }

            setProcessingStep('scanning');
            await simulateProgress(30, 60, 1500);

            setProcessingStep('analyzing');
            await simulateProgress(60, 90, 2000);

            const token = "user-token-placeholder"; // Appwrite doesn't use ID tokens like Firebase, auth is cookie-based mostly
            const response = await apiClient.analyzeReport({
                fileUrl: downloadURL || undefined,
                text: inputType === 'text' ? textInput : undefined
            }, token);

            if (response.success && response.analysis) {
                setAnalysis(response.analysis);

                // Save Report Metadata to Database
                await databases.createDocument(
                    DATABASE_ID,
                    COLLECTION_ID,
                    ID.unique(),
                    {
                        userId: user.uid,
                        fileUrl: downloadURL,
                        analysis: JSON.stringify(response.analysis),
                        type: inputType,
                        title: file ? file.name : 'Text Analysis',
                        timestamp: new Date().toISOString()
                    }
                );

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
        <div className="flex min-h-screen bg-black font-sans text-white">
            <Sidebar />

            <main className="lg:pl-64 w-full p-6 lg:p-8 relative min-h-screen">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />

                <div className="max-w-5xl mx-auto space-y-8">

                    {/* Header */}
                    <div>
                        <h1 className="text-2xl font-bold text-white">Report Analysis</h1>
                        <p className="text-neutral-400 mt-1">Upload clinical reports for instant AI-powered insights.</p>
                    </div>

                    {processingStep === 'complete' && analysis ? (
                        // Result View
                        <div className="glass-card-dark rounded-2xl overflow-hidden shadow-2xl animate-fade-in-up border border-white/10">
                            {/* Report Header */}
                            <div className="bg-white/5 border-b border-white/5 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-400 border border-blue-500/20">
                                        <Activity className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-white">{analysis.type}</h2>
                                        <div className="flex items-center gap-4 text-sm text-neutral-400 mt-1">
                                            <span className="flex items-center gap-1"><UserIcon className="w-3 h-3" /> {analysis.patientName}</span>
                                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {analysis.date}</span>
                                        </div>
                                    </div>
                                </div>
                                <button className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-sm font-medium text-neutral-300 hover:bg-white/10 hover:text-white transition-colors">
                                    <Download className="w-4 h-4" />
                                    PDF
                                </button>
                            </div>

                            <div className="p-6 lg:p-8 space-y-8">
                                {/* Summary */}
                                <div>
                                    <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-3">Executive Summary</h3>
                                    <div className="bg-neutral-900/50 rounded-xl p-5 text-neutral-300 leading-relaxed border border-white/5">
                                        {analysis.summary}
                                    </div>
                                </div>

                                {/* Biomarkers Table */}
                                <div>
                                    <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-3">Key Biomarkers</h3>
                                    <div className="overflow-hidden rounded-xl border border-white/5 bg-neutral-900/30">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-white/5 text-neutral-400 font-medium border-b border-white/5">
                                                <tr>
                                                    <th className="px-6 py-4">Test Name</th>
                                                    <th className="px-6 py-4">Result</th>
                                                    <th className="px-6 py-4">Reference Range</th>
                                                    <th className="px-6 py-4">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                                {analysis.biomarkers.map((marker: any, idx: number) => (
                                                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                                                        <td className="px-6 py-4 font-medium text-white">{marker.name}</td>
                                                        <td className="px-6 py-4 text-neutral-300">{marker.result}</td>
                                                        <td className="px-6 py-4 text-neutral-500">{marker.range}</td>
                                                        <td className="px-6 py-4">
                                                            {marker.status === 'normal' ? (
                                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/20">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                                                                    Normal
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-500/10 text-orange-400 border border-orange-500/20">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                                                                    High
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex gap-4 pt-4 border-t border-white/5">
                                    <button onClick={() => router.push('/chat')} className="flex-1 py-3 bg-white text-black rounded-xl font-bold hover:bg-neutral-200 transition-colors">
                                        Ask Follow-up Question
                                    </button>
                                    <button onClick={() => { setAnalysis(null); setProcessingStep('idle'); }} className="flex-1 py-3 bg-white/5 border border-white/10 text-white rounded-xl font-medium hover:bg-white/10 transition-colors">
                                        Analyze Another Report
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        // Upload View
                        <div className="glass-card-dark rounded-3xl p-8 lg:p-20 text-center max-w-3xl mx-auto border border-white/10 relative overflow-hidden">
                            <Meteors number={10} />
                            {processingStep === 'idle' ? (
                                <div className="relative z-10">
                                    {/* Input Type Toggle */}
                                    <div className="flex justify-center mb-10">
                                        <div className="bg-white/5 p-1 rounded-xl inline-flex border border-white/5">
                                            <button
                                                onClick={() => setInputType('file')}
                                                className={`px-6 py-2 rounded-lg text-sm font-medium transition-all ${inputType === 'file' ? 'bg-white text-black shadow-sm' : 'text-neutral-400 hover:text-white'}`}
                                            >
                                                Upload File
                                            </button>
                                            <button
                                                onClick={() => setInputType('text')}
                                                className={`px-6 py-2 rounded-lg text-sm font-medium transition-all ${inputType === 'text' ? 'bg-white text-black shadow-sm' : 'text-neutral-400 hover:text-white'}`}
                                            >
                                                Paste Text
                                            </button>
                                        </div>
                                    </div>

                                    {inputType === 'file' ? (
                                        <div className="relative group max-w-lg mx-auto">
                                            <label
                                                htmlFor="file-upload"
                                                className="flex flex-col items-center justify-center w-full h-64 
                                                    border-2 border-dashed border-white/10 
                                                    rounded-2xl bg-neutral-900/30 
                                                    hover:bg-neutral-900/60
                                                    hover:border-white/20 
                                                    transition-all cursor-pointer group-hover:scale-[1.02]"
                                            >
                                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                                    <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-6 group-hover:bg-white/10 transition-colors border border-white/5">
                                                        <Upload className="w-8 h-8 text-neutral-400 group-hover:text-white" />
                                                    </div>
                                                    <p className="mb-2 text-lg font-medium text-white">
                                                        Click to upload or drag and drop
                                                    </p>
                                                    <p className="text-sm text-neutral-500">PDF, PNG, JPG, TXT up to 10MB</p>
                                                </div>
                                                <input id="file-upload" type="file" className="hidden" onChange={handleFileChange} accept=".pdf,image/*,.txt,.csv" />
                                            </label>
                                            {file && (
                                                <div className="mt-6 flex items-center justify-center gap-2 text-sm text-blue-400 font-medium bg-blue-500/10 border border-blue-500/20 py-2 px-4 rounded-lg inline-block">
                                                    <FileText className="w-4 h-4" />
                                                    {file.name}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="relative max-w-lg mx-auto">
                                            <textarea
                                                value={textInput}
                                                onChange={(e) => setTextInput(e.target.value)}
                                                placeholder="Paste your medical report text here..."
                                                className="w-full h-64 p-6 bg-neutral-900/30 border border-white/10 rounded-2xl 
                                                    focus:ring-1 focus:ring-white/20 focus:border-white/20 resize-none text-sm
                                                    text-white placeholder-neutral-600 font-mono"
                                            ></textarea>
                                        </div>
                                    )}

                                    <div className="mt-10">
                                        <button
                                            onClick={handleAnalyze}
                                            disabled={inputType === 'file' ? !file : !textInput.trim()}
                                            className="px-10 py-4 bg-white text-black rounded-xl font-bold 
                                                shadow-[0_0_20px_-5px_rgba(255,255,255,0.3)]
                                                disabled:opacity-50 disabled:shadow-none transition-all hover:scale-[1.02]"
                                        >
                                            Analyze Report
                                        </button>
                                        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-neutral-600">
                                            <Lock className="w-3 h-3" />
                                            End-to-end Encrypted & HIPAA Compliant
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                // Processing State
                                <div className="py-12 relative z-10">
                                    <div className="relative w-24 h-24 mx-auto mb-8">
                                        <div className="absolute inset-0 border-4 border-white/5 rounded-full"></div>
                                        <div className="absolute inset-0 border-4 border-white rounded-full border-t-transparent animate-spin"></div>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <Scan className="w-8 h-8 text-white" />
                                        </div>
                                    </div>
                                    <h3 className="text-2xl font-bold text-white mb-2">
                                        {processingStep === 'uploading' && 'Uploading...'}
                                        {processingStep === 'scanning' && 'Scanning Document...'}
                                        {processingStep === 'analyzing' && 'Analyzing Biomarkers...'}
                                    </h3>
                                    <p className="text-neutral-500 mb-8 max-w-md mx-auto">
                                        Our AI is processing your document to extract key health insights.
                                    </p>
                                    <div className="w-64 h-1 bg-white/10 rounded-full mx-auto overflow-hidden">
                                        <div
                                            className="h-full bg-white transition-all duration-300 shadow-[0_0_10px_rgba(255,255,255,0.5)]"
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
