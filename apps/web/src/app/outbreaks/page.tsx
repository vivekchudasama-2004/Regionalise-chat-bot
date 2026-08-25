import Sidebar from '@/components/layout/Sidebar';
import OutbreakDashboard from '@/components/outbreaks/OutbreakDashboard';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function OutbreaksPage() {
    return (
        <ProtectedRoute>
            <div className="flex h-screen bg-slate-50 dark:bg-[#080c14]">
                <Sidebar />
                <main className="flex-1 lg:pl-64 overflow-auto">
                    <OutbreakDashboard />
                </main>
            </div>
        </ProtectedRoute>
    );
}
