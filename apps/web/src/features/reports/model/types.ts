/** Shared report domain types — single source of truth for the feature. */

export interface ReportHistoryItem {
    $id: string;
    title?: string;
    analysis?: string;
    timestamp?: string;
    type?: string;
}

export interface AnalyzePayload {
    text?: string;
    file?: File;
}

export interface AppwriteError {
    code?: number;
    message?: string;
}

export type ProcessingStep = 'idle' | 'uploading' | 'scanning' | 'analyzing' | 'complete';

export function toAppwriteError(err: unknown): AppwriteError {
    if (err && typeof err === 'object') return err as AppwriteError;
    return {};
}
