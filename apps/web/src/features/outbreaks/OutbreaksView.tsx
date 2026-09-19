import CommandShell from '@/components/navigation/CommandShell';
import OutbreakDashboard from '@/features/outbreaks/components/OutbreakDashboard';
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';

export default function OutbreaksPage() {
    return (
        <ProtectedRoute>
            <CommandShell
                active="/outbreaks"
                eyebrow="Disease radar"
                title="Outbreak radar"
                subtitle="Live disease trends, hotspots and regional records."
                actions={<span className="ck-pill ck-pill--live">Live</span>}
            >
                <OutbreakDashboard />
            </CommandShell>
        </ProtectedRoute>
    );
}
