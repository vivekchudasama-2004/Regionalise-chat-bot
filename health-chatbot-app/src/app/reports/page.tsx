'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, storage } from '@/lib/firebase/config';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import {
    Upload, FileText, Shield, CheckCircle, AlertCircle,
    Loader2, Scan, ArrowRight, File as FileIcon, X, Zap, ChevronLeft,
    Activity, Lock, Calendar, User as UserIcon, Download, Check,
    FileType
} from 'lucide-react';

export default function ReportsPage() {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [file, setFile] = useState<File | null>(null);
    const [textInput, setTextInput] = useState('');
    const [inputType, setInputType] = useState<'file' | 'text'>('file');
    const [analysis, setAnalysis] = useState<any | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [processingStep, setProcessingStep] = useState<'idle' | 'uploading' | 'scanning' | 'analyzing' | 'complete'>('idle');
    const [progress, setProgress] = useState(0);
    const router = useRouter();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) {
                setUser(user);
            } else {
                router.push('/login');
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [router]);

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
                // 1. Upload File
                await simulateProgress(0, 30, 1500);
                const storageRef = ref(storage, `reports/${user.uid}/${Date.now()}_${file.name}`);
                await uploadBytes(storageRef, file);
                downloadURL = await getDownloadURL(storageRef);
            } else {
                // Text input - skip upload
                await simulateProgress(0, 30, 500);
            }

            setProcessingStep('scanning');
            await simulateProgress(30, 60, 1500);

            setProcessingStep('analyzing');
            await simulateProgress(60, 90, 2000);

            // 2. Analyze (Mock for now as backend might not support text directly yet in this demo)
            // In a real app, we'd send textInput or downloadURL

            // Mock Result
            setAnalysis({
                patientName: user.displayName || 'Vivek Chudasama',
                patientId: 'PID-2023-8492',
                date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                type: 'Comprehensive Metabolic Panel',
                summary: 'The metabolic panel shows normal kidney and liver function. Glucose levels are slightly elevated, which may indicate pre-diabetes or recent dietary intake. Electrolyte balance is within optimal range.',
                biomarkers: [
                    { name: 'Glucose', result: '105 mg/dL', range: '70-99', status: 'high' },
                    { name: 'Calcium', result: '9.5 mg/dL', range: '8.5-10.2', status: 'normal' },
                    { name: 'Sodium', result: '140 mmol/L', range: '135-145', status: 'normal' },
                    { name: 'Potassium', result: '4.2 mmol/L', range: '3.5-5.0', status: 'normal' },
                    { name: 'Creatinine', result: '0.9 mg/dL', range: '0.6-1.2', status: 'normal' }
                ],
                recommendations: [
                    'Reduce sugar intake and monitor carbohydrate consumption.',
                    'Schedule a follow-up fasting glucose test in 3 months.',
                    'Maintain regular exercise routine.'
                ]
            });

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
        <div className="flex min-h-screen bg-gray-50 font-sans text-gray-900">
            <Sidebar />

            <main className="lg:pl-64 w-full p-6 lg:p-8">
                <div className="max-w-5xl mx-auto space-y-8">

                    {/* Header */}
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Medical Report Analysis</h1>
                        <p className="text-gray-500 mt-1">Upload your clinical reports or paste text for an instant AI-powered summary.</p>
                    </div>

                    {processingStep === 'complete' && analysis ? (
                        // Result View
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in-up">
                            {/* Report Header */}
                            <div className="bg-blue-50/50 border-b border-gray-100 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                                        <Activity className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-gray-900">{analysis.type}</h2>
                                        <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                                            <span className="flex items-center gap-1"><UserIcon className="w-3 h-3" /> {analysis.patientName}</span>
                                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {analysis.date}</span>
                                            <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs font-medium">ID: {analysis.patientId}</span>
                                        </div>
                                    </div>
                                </div>
                                <button className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition-colors shadow-sm">
                                    <Download className="w-4 h-4" />
                                    Download PDF
                                </button>
                            </div>

                            <div className="p-6 lg:p-8 space-y-8">
                                {/* Summary */}
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Executive Summary</h3>
                                    <div className="bg-blue-50 rounded-xl p-4 text-gray-700 leading-relaxed border border-blue-100">
                                        {analysis.summary}
                                    </div>
                                </div>

                                {/* Biomarkers Table */}
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Key Biomarkers</h3>
                                    <div className="overflow-hidden rounded-xl border border-gray-200">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-200">
                                                <tr>
                                                    <th className="px-6 py-3">Test Name</th>
                                                    <th className="px-6 py-3">Result</th>
                                                    <th className="px-6 py-3">Reference Range</th>
                                                    <th className="px-6 py-3">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 bg-white">
                                                {analysis.biomarkers.map((marker: any, idx: number) => (
                                                    <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                                        <td className="px-6 py-4 font-medium text-gray-900">{marker.name}</td>
                                                        <td className="px-6 py-4 text-gray-700">{marker.result}</td>
                                                        <td className="px-6 py-4 text-gray-500">{marker.range}</td>
                                                        <td className="px-6 py-4">
                                                            {marker.status === 'normal' ? (
                                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                                                                    Normal
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-700">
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

                                {/* Recommendations */}
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Recommendations</h3>
                                    <div className="space-y-3">
                                        {analysis.recommendations.map((rec: string, idx: number) => (
                                            <div key={idx} className="flex items-start gap-3">
                                                <div className="mt-0.5 p-0.5 bg-blue-100 rounded-full">
                                                    <Check className="w-3 h-3 text-blue-600" />
                                                </div>
                                                <span className="text-gray-700">{rec}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex gap-4 pt-4 border-t border-gray-100">
                                    <button onClick={() => router.push('/chat')} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors shadow-sm">
                                        Ask Follow-up Question
                                    </button>
                                    <button onClick={() => router.push('/hospitals')} className="flex-1 py-3 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl font-medium transition-colors">
                                        Find Specialist
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        // Upload View
                        <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 lg:p-12 text-center max-w-3xl mx-auto">
                            {processingStep === 'idle' ? (
                                <>
                                    {/* Input Type Toggle */}
                                    <div className="flex justify-center mb-8">
                                        <div className="bg-gray-100 p-1 rounded-xl inline-flex">
                                            <button
                                                onClick={() => setInputType('file')}
                                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${inputType === 'file' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                            >
                                                Upload File
                                            </button>
                                            <button
                                                onClick={() => setInputType('text')}
                                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${inputType === 'text' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                            >
                                                Paste Text
                                            </button>
                                        </div>
                                    </div>

                                    {inputType === 'file' ? (
                                        <div className="relative group">
                                            <label
                                                htmlFor="file-upload"
                                                className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed border-gray-300 rounded-2xl bg-gray-50 hover:bg-blue-50 hover:border-blue-300 transition-all cursor-pointer"
                                            >
                                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                                    <div className="w-16 h-16 bg-white rounded-full shadow-sm flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                                                        <Upload className="w-8 h-8 text-blue-600" />
                                                    </div>
                                                    <p className="mb-2 text-lg font-medium text-gray-700">
                                                        <span className="text-blue-600 font-bold hover:underline">Click to upload</span> or drag and drop
                                                    </p>
                                                    <p className="text-sm text-gray-500">PDF, PNG, JPG, TXT, CSV up to 10MB</p>
                                                </div>
                                                <input id="file-upload" type="file" className="hidden" onChange={handleFileChange} accept=".pdf,image/*,.txt,.csv" />
                                            </label>
                                            {file && (
                                                <div className="mt-4 flex items-center justify-center gap-2 text-sm text-blue-600 font-medium bg-blue-50 py-2 px-4 rounded-lg inline-block">
                                                    <FileIcon className="w-4 h-4" />
                                                    {file.name}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="relative">
                                            <textarea
                                                value={textInput}
                                                onChange={(e) => setTextInput(e.target.value)}
                                                placeholder="Paste your medical report text here..."
                                                className="w-full h-64 p-4 bg-gray-50 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none text-sm"
                                            ></textarea>
                                        </div>
                                    )}

                                    <div className="mt-8">
                                        <button
                                            onClick={handleAnalyze}
                                            disabled={inputType === 'file' ? !file : !textInput.trim()}
                                            className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-lg shadow-blue-200 disabled:opacity-50 disabled:shadow-none transition-all hover:-translate-y-0.5"
                                        >
                                            Analyze Report
                                        </button>
                                        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-gray-400">
                                            <Lock className="w-3 h-3" />
                                            End-to-end Encrypted & HIPAA Compliant
                                        </div>
                                    </div>
                                </>
                            ) : (
                                // Processing State
                                <div className="py-12">
                                    <div className="relative w-24 h-24 mx-auto mb-6">
                                        <div className="absolute inset-0 border-4 border-gray-100 rounded-full"></div>
                                        <div className="absolute inset-0 border-4 border-blue-600 rounded-full border-t-transparent animate-spin"></div>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <Scan className="w-8 h-8 text-blue-600" />
                                        </div>
                                    </div>
                                    <h3 className="text-xl font-bold text-gray-900 mb-2">
                                        {processingStep === 'uploading' && 'Uploading...'}
                                        {processingStep === 'scanning' && 'Scanning Document...'}
                                        {processingStep === 'analyzing' && 'Analyzing Biomarkers...'}
                                    </h3>
                                    <p className="text-gray-500 mb-6 max-w-md mx-auto">
                                        Please wait while our AI processes your report to extract key health insights.
                                    </p>
                                    <div className="w-64 h-2 bg-gray-100 rounded-full mx-auto overflow-hidden">
                                        <div
                                            className="h-full bg-blue-600 transition-all duration-300"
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
