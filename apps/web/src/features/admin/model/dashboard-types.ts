/** Admin dashboard view models — normalised at the fetch boundary. */

export interface DashboardStats {
    totalUsers: number;
    activeUsers: number;
    totalChats: number;
    totalReports: number;
    systemHealth: string;
}

export interface ActivityItem {
    id: string;
    type: string;
    action: string;
    user: string;
    timestamp: string;
    details: string;
}

export interface NameValueRow {
    name: string;
    value: number;
}

export interface DetailedUserRow {
    name?: string;
    email?: string;
    chats: number;
    reports: number;
    searches: number;
}

export type AdminTab = 'overview' | 'users' | 'analytics' | 'documents' | 'activity';

export function toNameValueRow(r: unknown): NameValueRow {
    const o = (r ?? {}) as Record<string, unknown>;
    return { name: String(o.name ?? ''), value: Number(o.value ?? 0) || 0 };
}

export function toDetailedUserRow(r: unknown): DetailedUserRow {
    const o = (r ?? {}) as Record<string, unknown>;
    return {
        name: typeof o.name === 'string' ? o.name : undefined,
        email: typeof o.email === 'string' ? o.email : undefined,
        chats: Number(o.chats ?? 0) || 0,
        reports: Number(o.reports ?? 0) || 0,
        searches: Number(o.searches ?? 0) || 0,
    };
}
