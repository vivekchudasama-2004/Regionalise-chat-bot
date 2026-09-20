'use client';

import { useState, useCallback } from 'react';
import { authedFetch, getAuthHeaders } from '@/shared/lib/api/auth';
import { fetchJSONCached } from '@/shared/lib/api/cache';
import { API_BASE_URL } from '@/shared/lib/config/env';
import toast from 'react-hot-toast';
import {
    toNameValueRow, toDetailedUserRow,
    type ActivityItem, type AdminTab, type DashboardStats,
    type DetailedUserRow, type NameValueRow,
} from './dashboard-types';

/** All admin data + side-effects. AdminView keeps tab shell + layout only. */
export function useAdminDashboard() {
    const [activeTab, setActiveTab] = useState<AdminTab>('overview');
    const [stats, setStats] = useState<DashboardStats>({
        totalUsers: 0, activeUsers: 0, totalChats: 0, totalReports: 0, systemHealth: 'Unknown',
    });
    const [activityLog, setActivityLog] = useState<ActivityItem[]>([]);
    const [userGrowth, setUserGrowth] = useState<NameValueRow[]>([]);
    const [featureUsage, setFeatureUsage] = useState<NameValueRow[]>([]);
    const [keywordStats, setKeywordStats] = useState<NameValueRow[]>([]);
    const [detailedUsers, setDetailedUsers] = useState<DetailedUserRow[]>([]);
    const [insights, setInsights] = useState<{ content: string } | null>(null);
    const [dashboardLoading, setDashboardLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [documents, setDocuments] = useState<{ name: string; size: number; type: string }[]>([]);

    const fetchDocuments = useCallback(async () => {
        try {
            const response = await authedFetch(`${API_BASE_URL}/ingest/files`);
            if (response.ok) setDocuments(await response.json());
        } catch (error) {
            console.error('Failed to fetch documents:', error);
        }
    }, []);

    const fetchDashboardData = useCallback(async () => {
        setDashboardLoading(true);
        try {
            const headers = await getAuthHeaders();
            const safe = <T,>(p: Promise<T>): Promise<T | null> =>
                p.catch((err) => { console.error('Dashboard fetch failed:', err); return null; });

            const [s, activity, growth, usage, keywords, users, insightsData] = await Promise.all([
                safe(fetchJSONCached<DashboardStats>(`${API_BASE_URL}/admin/stats`, { headers })),
                safe(fetchJSONCached<ActivityItem[]>(`${API_BASE_URL}/admin/activity?limit=50`, { headers })),
                safe(fetchJSONCached<unknown[]>(`${API_BASE_URL}/admin/users/growth`, { headers })),
                safe(fetchJSONCached<unknown[]>(`${API_BASE_URL}/admin/analytics/usage`, { headers })),
                safe(fetchJSONCached<unknown[]>(`${API_BASE_URL}/admin/analytics/keywords`, { headers })),
                safe(fetchJSONCached<unknown[]>(`${API_BASE_URL}/admin/analytics/users`, { headers }, 60_000)),
                safe(fetchJSONCached<{ content: string }>(`${API_BASE_URL}/admin/analytics/insights`, { headers }, 300_000)),
            ]);

            if (s) setStats(s);
            if (activity) setActivityLog(activity);
            if (growth) setUserGrowth(growth.map(toNameValueRow));
            if (usage) setFeatureUsage(usage.map(toNameValueRow));
            if (keywords) setKeywordStats(keywords.map(toNameValueRow));
            if (users) setDetailedUsers(users.map(toDetailedUserRow));
            if (insightsData) setInsights(insightsData);
        } catch (error) {
            console.error('Dashboard Load Error', error);
        } finally {
            setDashboardLoading(false);
        }
    }, []);

    const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        setUploading(true);
        setUploadStatus(null);
        const formData = new FormData();
        Array.from(files).forEach((file) => formData.append('files', file));
        try {
            const response = await authedFetch(`${API_BASE_URL}/ingest/upload`, { method: 'POST', body: formData });
            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || 'Upload failed');
            setUploadStatus({ type: 'success', message: data.message });
            fetchDocuments();
        } catch (error: unknown) {
            setUploadStatus({ type: 'error', message: error instanceof Error ? error.message : 'Upload failed' });
        } finally {
            setUploading(false);
            if (e.target) e.target.value = '';
        }
    }, [fetchDocuments]);

    const confirmDelete = useCallback(async () => {
        const filename = pendingDelete;
        if (!filename) return;
        setDeleting(true);
        try {
            const response = await authedFetch(`${API_BASE_URL}/ingest/files/${filename}`, { method: 'DELETE' });
            if (response.ok) {
                toast.success(`Deleted ${filename}`);
                fetchDocuments();
            } else {
                toast.error('Failed to delete file');
            }
        } catch (error) {
            console.error('Error deleting file:', error);
            toast.error('Failed to delete file');
        } finally {
            setDeleting(false);
            setPendingDelete(null);
        }
    }, [pendingDelete, fetchDocuments]);

    return {
        activeTab, setActiveTab,
        stats, activityLog, userGrowth, featureUsage, keywordStats, detailedUsers, insights,
        dashboardLoading, sidebarOpen, setSidebarOpen,
        pendingDelete, setPendingDelete, deleting,
        uploading, uploadStatus, documents,
        fetchDocuments, fetchDashboardData, handleFileUpload, confirmDelete,
    };
}
