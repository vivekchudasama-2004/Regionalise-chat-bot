'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    LayoutDashboard,
    MessageSquare,
    FileText,
    MapPin,
    Settings,
    LogOut,
    Activity,
    Plus,
    Shield
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { logout, isAdmin } = useAuth(); // Use new AuthContext

    const handleLogout = async () => {
        try {
            await logout();
            // router.push('/') is handled in AuthContext now
        } catch (error) {
            console.error('Error signing out:', error);
        }
    };

    const navItems = [
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
        { name: 'AI Chat', href: '/chat', icon: MessageSquare },
        { name: 'Regional Chat', href: '/regional-chat', icon: MessageSquare },
        { name: 'Analysis', href: '/reports', icon: FileText },
        { name: 'Find Care', href: '/hospitals', icon: MapPin },
    ];

    if (isAdmin) {
        navItems.push({ name: 'Admin Console', href: '/admin', icon: Shield });
    }

    return (
        <>
            {/* Mobile Overlay */}
            <div className="fixed inset-0 bg-black/80 z-40 lg:hidden hidden" />

            <aside className="fixed top-0 left-0 h-full w-64 bg-background/95 backdrop-blur-xl border-r border-border z-50 flex flex-col hidden lg:flex">
                {/* Logo */}
                <div className="p-6">
                    <Link href="/dashboard" className="flex items-center gap-3 group">
                        <div className="w-8 h-8 bg-neutral-900 dark:bg-white rounded-lg flex items-center justify-center text-white dark:text-black shadow-[0_0_15px_-3px_rgba(0,0,0,0.3)] dark:shadow-[0_0_15px_-3px_rgba(255,255,255,0.3)] transition-shadow group-hover:shadow-[0_0_20px_0px_rgba(0,0,0,0.5)] dark:group-hover:shadow-[0_0_20px_0px_rgba(255,255,255,0.5)]">
                            <Activity className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-foreground text-lg tracking-tight">Health AI</span>
                    </Link>
                </div>

                {/* New Chat Action */}
                <div className="px-4 mb-6">
                    <Link
                        href="/chat"
                        className="flex items-center justify-center gap-2 w-full py-3 bg-neutral-900 dark:bg-white text-white dark:text-black rounded-xl font-semibold hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors shadow-[0_0_20px_-5px_rgba(0,0,0,0.2)] dark:shadow-[0_0_20px_-5px_rgba(255,255,255,0.2)]"
                    >
                        <Plus className="w-4 h-4" />
                        New Chat
                    </Link>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-4 space-y-2">
                    <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider px-4 mb-2">Platform</div>
                    {navItems.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 group ${isActive
                                    ? 'bg-neutral-100 dark:bg-white/10 text-neutral-900 dark:text-white font-medium border border-neutral-200 dark:border-white/5'
                                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-white/5'
                                    }`}
                            >
                                <item.icon className={`w-5 h-5 ${isActive ? 'text-neutral-900 dark:text-white' : 'text-neutral-500 group-hover:text-neutral-900 dark:group-hover:text-white'}`} />
                                {item.name}
                            </Link>
                        );
                    })}
                </nav>

                {/* Footer */}
                <div className="p-4 border-t border-border">
                    <Link
                        href="/profile"
                        className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 mb-2 ${pathname === '/profile'
                            ? 'bg-neutral-100 dark:bg-white/10 text-neutral-900 dark:text-white font-medium'
                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-white/5'
                            }`}
                    >
                        <Settings className="w-5 h-5 text-neutral-500" />
                        Settings
                    </Link>
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-neutral-500 dark:text-neutral-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all duration-200"
                    >
                        <LogOut className="w-5 h-5" />
                        Sign Out
                    </button>
                </div>
            </aside>
        </>
    );
}
