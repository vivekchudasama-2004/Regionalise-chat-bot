/* features/admin/model/types.ts — admin dashboard view models (OMS model/). */

export interface DashboardStats {
    totalUsers: number;
    activeUsers: number;
    totalChats: number;
    systemHealth: 'healthy' | 'degraded' | 'down';
}

export interface ActivityItem {
    id: string;
    user: string;
    action: string;
    timestamp: string;
    type: 'info' | 'warning' | 'error' | 'success';
}
