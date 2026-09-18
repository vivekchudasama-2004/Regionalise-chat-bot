import Sidebar from '@/layout/Sidebar';
import OutbreakDashboard from '@/components/outbreaks/components/OutbreakDashboard';
import { ProtectedRoute } from '@/components/auth/components/ProtectedRoute';

export default function OutbreaksPage() {
    return (
        <ProtectedRoute>
            <div className="flex h-dvh bg-slate-50 dark:bg-[var(--md-sys-color-night-950)]">
                <Sidebar />
                <main className="flex-1 lg:pl-64 overflow-auto">
                    <OutbreakDashboard />
                </main>
            </div>
        </ProtectedRoute>
    );
}
