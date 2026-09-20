'use client';

import { useState, useCallback } from 'react';
import { storage, databases } from '@/shared/lib/appwrite/client';
import { apiClient } from '@/shared/lib/api/client';
import { AnalyticsService } from '@/shared/lib/analytics/service';
import { ID, Query } from 'appwrite';
import { appwriteIds } from '@/shared/lib/config/env';
import {
    toAppwriteError,
    type AnalyzePayload,
    type ProcessingStep,
    type ReportHistoryItem,
} from './types';

const { databaseId: DATABASE_ID, bucketId: BUCKET_ID, collectionId: COLLECTION_ID } = appwriteIds();

interface UseReportAnalysisArgs {
    userUid?: string;
    userLabel?: string;
    inputType: 'file' | 'text';
    file: File | null;
    textInput: string;
}

/**
 * Encapsulates report mutation state, OCR progress, and history fetching.
 * ReportsView stays a thin orchestrator; all side-effects live here.
 */
export function useReportAnalysis({ userUid, userLabel, inputType, file, textInput }: UseReportAnalysisArgs) {
    const [analysis, setAnalysis] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [storageWarning, setStorageWarning] = useState<string | null>(null);
    const [processingStep, setProcessingStep] = useState<ProcessingStep>('idle');
    const [progress, setProgress] = useState(0);
    const [pastReports, setPastReports] = useState<ReportHistoryItem[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const reset = useCallback(() => {
        setError(null);
        setStorageWarning(null);
        setProcessingStep('idle');
        setProgress(0);
    }, []);

    const fetchHistory = useCallback(async () => {
        if (!userUid) return;
        setLoadingHistory(true);
        try {
            const response = await databases.listDocuments(DATABASE_ID, COLLECTION_ID, [
                Query.equal('userId', userUid),
                Query.orderDesc('timestamp'),
            ]);
            setPastReports(response.documents as unknown as ReportHistoryItem[]);
        } catch (err) {
            console.error('Failed to fetch reports:', err);
        } finally {
            setLoadingHistory(false);
        }
    }, [userUid]);

    const analyze = useCallback(async () => {
        if ((inputType === 'file' && !file) || (inputType === 'text' && !textInput.trim()) || !userUid) return;

        setProcessingStep('uploading');
        setProgress(5);
        setError(null);
        setStorageWarning(null);

        try {
            let downloadURL = '';
            let contentToAnalyze = inputType === 'text' ? textInput : undefined;

            if (inputType === 'file' && file) {
                try {
                    const fileUpload = await storage.createFile(BUCKET_ID, ID.unique(), file);
                    const url = storage.getFileView(BUCKET_ID, fileUpload.$id);
                    downloadURL = url.toString();
                } catch (uploadError: unknown) {
                    console.error('Storage upload failed (optional)', uploadError);
                    const code = toAppwriteError(uploadError).code;
                    setStorageWarning(
                        code === 404
                            ? 'Backup storage bucket not found — analysis continues without a saved copy.'
                            : code === 401 || code === 403
                              ? 'No permission to save a backup copy — analysis continues without it.'
                              : 'Could not save a backup copy of the file — analysis continues without it.'
                    );
                }
                setProgress(15);

                if (file.type.startsWith('image/')) {
                    setProcessingStep('scanning');
                    setProgress(20);
                    const { default: Tesseract } = await import('tesseract.js');
                    const result = await Tesseract.recognize(file, 'eng', {
                        logger: (m: { status: string; progress: number }) => {
                            if (m.status === 'recognizing text') setProgress(20 + m.progress * 50);
                        },
                    });
                    contentToAnalyze = result.data.text;
                    if (!contentToAnalyze || contentToAnalyze.trim().length === 0) {
                        throw new Error('Could not read any text from this image. Please ensure the image is clear.');
                    }
                }
            }

            setProcessingStep('analyzing');
            setProgress(inputType === 'file' && file?.type.startsWith('image/') ? 70 : 40);

            const apiPayload: AnalyzePayload = {};
            if (contentToAnalyze) apiPayload.text = contentToAnalyze;
            else if (inputType === 'file' && file) apiPayload.file = file;

            const response = await apiClient.analyzeReport(apiPayload);

            if (response.success && response.analysis) {
                setAnalysis(response.analysis);
                try {
                    const reportId = Date.now() % 2000000000;
                    await databases.createDocument(DATABASE_ID, COLLECTION_ID, ID.unique(), {
                        userId: userUid,
                        fileUrl: downloadURL,
                        analysis: response.analysis,
                        type: inputType,
                        title: file ? file.name : contentToAnalyze?.slice(0, 30) + '...' || 'Text Analysis',
                        timestamp: new Date().toISOString(),
                        reportId,
                        status: 'resolved',
                        submittedBy: null,
                        description: 'Medical Report Analysis',
                        resolvedBy: null,
                        relatedChatId: null,
                    });
                } catch (dbError: unknown) {
                    console.error('Failed to save report to history', dbError);
                    const dbCode = toAppwriteError(dbError).code;
                    if (dbCode === 404) setError('Analysis complete, but failed to save to history. Database collection missing.');
                    else if (dbCode === 400) setError('Failed to save report: Invalid data format.');
                }
            } else {
                throw new Error(response.error || 'Failed to analyze report');
            }

            setProcessingStep('complete');
            setProgress(100);
            AnalyticsService.logEvent('Report Uploaded', userLabel || 'User', 'info');
            AnalyticsService.incrementStat('totalReports');
        } catch (err: unknown) {
            console.error('Error processing report:', err);
            setError(err instanceof Error ? err.message : 'Failed to process report. Please try again.');
            setProcessingStep('idle');
            setProgress(0);
        }
    }, [file, inputType, textInput, userLabel, userUid]);

    return {
        analysis, setAnalysis,
        error, storageWarning, setStorageWarning,
        processingStep, setProcessingStep, progress,
        pastReports, loadingHistory, fetchHistory,
        analyze, reset,
    };
}
