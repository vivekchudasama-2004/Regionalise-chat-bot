import { redirect } from 'next/navigation';

// DS-02: /activity removed from IA — recent activity lives on /dashboard.
// Previous implementation preserved in git history.
export default function ActivityRedirect() {
    redirect('/dashboard');
}
