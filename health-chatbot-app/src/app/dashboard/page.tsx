'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from '@/components/Sidebar';
import {
    MessageSquare, FileText, MapPin, Activity, ArrowRight,
    TrendingUp, Plus, Search, Calendar, Clock, ChevronRight
} from 'lucide-react';

export default function DashboardPage() {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [stats, setStats] = useState({
        chats: 0,
        reports: 0,
        hospitals: 0
    });
    const [recentActivity, setRecentActivity] = useState<any[]>([]);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    useEffect(() => {
        if (user) {
            // Load stats and recent chats from local storage
            const savedSessions = localStorage.getItem(`chat_sessions_${user.uid}`);
            const sessions = savedSessions ? JSON.parse(savedSessions) : [];

            // Mock stats for demo
            setStats({
                chats: sessions.length,
                reports: 12, // Mock
                hospitals: 5 // Mock
            });

            // Mock recent activity
            setRecentActivity([
                { id: 1, type: 'chat', title: 'Symptom Check: Fever', date: '2 mins ago', icon: MessageSquare, color: 'text-blue-600', bg: 'bg-blue-100' },
                { id: 2, type: 'report', title: 'Blood Work Analysis', date: 'Yesterday', icon: FileText, color: 'text-violet-600', bg: 'bg-violet-100' },
                { id: 3, type: 'hospital', title: 'Found: City Hospital', date: '2 days ago', icon: MapPin, color: 'text-orange-600', bg: 'bg-orange-100' },
            ]);
        }
    }, [user]);

    if (loading) return null;
    if (!user) return null;

    return (
        <div className="min-h-screen bg-gray-50 font-sans text-gray-900">
            <Sidebar />

            <main className="lg:pl-64 min-h-screen transition-all duration-300">
                <div className="max-w-7xl mx-auto p-6 lg:p-8 space-y-8">

                    {/* Welcome Banner */}
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-3xl p-8 border border-blue-100 relative overflow-hidden">
                        <div className="relative z-10">
                            <h1 className="text-3xl font-bold text-gray-900 mb-2">
                                Hello, <span className="text-blue-600">{user.displayName?.split(' ')[0] || 'Vivek'}</span>!
                            </h1>
                            <p className="text-gray-600 max-w-xl text-lg">
                                Your health assistant is ready. What would you like to do today?
                            </p>
                        </div>
                        {/* Abstract Decorative Circle */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-200/20 rounded-full blur-3xl -mr-16 -mt-16"></div>
                    </div>

                    {/* Stats Row */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-blue-50 rounded-xl">
                                    <MessageSquare className="w-6 h-6 text-blue-600" />
                                </div>
                                <span className="flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">
                                    <TrendingUp className="w-3 h-3 mr-1" /> +12%
                                </span>
                            </div>
                            <h3 className="text-gray-500 text-sm font-medium">Total Chats</h3>
                            <p className="text-3xl font-bold text-gray-900 mt-1">{stats.chats}</p>
                        </div>

                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-violet-50 rounded-xl">
                                    <FileText className="w-6 h-6 text-violet-600" />
                                </div>
                                <span className="flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">
                                    <TrendingUp className="w-3 h-3 mr-1" /> +5%
                                </span>
                            </div>
                            <h3 className="text-gray-500 text-sm font-medium">Reports Analyzed</h3>
                            <p className="text-3xl font-bold text-gray-900 mt-1">{stats.reports}</p>
                        </div>

                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-orange-50 rounded-xl">
                                    <MapPin className="w-6 h-6 text-orange-600" />
                                </div>
                                <span className="flex items-center text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                                    <Clock className="w-3 h-3 mr-1" /> Just now
                                </span>
                            </div>
                            <h3 className="text-gray-500 text-sm font-medium">Hospitals Found</h3>
                            <p className="text-3xl font-bold text-gray-900 mt-1">{stats.hospitals}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Quick Start */}
                        <div className="lg:col-span-2 space-y-6">
                            <h2 className="text-xl font-bold text-gray-900">Quick Start</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Link href="/chat" className="group flex flex-col items-center justify-center p-6 bg-blue-600 rounded-2xl shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all hover:-translate-y-1">
                                    <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                                        <Plus className="w-6 h-6 text-white" />
                                    </div>
                                    <span className="text-white font-semibold">New Chat</span>
                                    <span className="text-blue-100 text-xs mt-1">Ask AI Assistant</span>
                                </Link>

                                <Link href="/reports" className="group flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-2xl shadow-sm hover:border-blue-300 hover:shadow-md transition-all hover:-translate-y-1">
                                    <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                                        <FileText className="w-6 h-6 text-gray-600 group-hover:text-blue-600 transition-colors" />
                                    </div>
                                    <span className="text-gray-900 font-semibold">Upload Report</span>
                                    <span className="text-gray-500 text-xs mt-1">Analyze PDF/Images</span>
                                </Link>

                                <Link href="/hospitals" className="group flex flex-col items-center justify-center p-6 bg-orange-50 border border-orange-100 rounded-2xl shadow-sm hover:bg-orange-100 transition-all hover:-translate-y-1">
                                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform shadow-sm">
                                        <Search className="w-6 h-6 text-orange-500" />
                                    </div>
                                    <span className="text-gray-900 font-semibold">Find Care</span>
                                    <span className="text-orange-600/80 text-xs mt-1">Locate Hospitals</span>
                                </Link>
                            </div>

                            {/* Feature Promo */}
                            <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex items-center justify-between">
                                <div>
                                    <h3 className="font-semibold text-gray-900">Need a full checkup?</h3>
                                    <p className="text-sm text-gray-500 mt-1">Our AI can guide you through a comprehensive symptom assessment.</p>
                                </div>
                                <Link href="/chat" className="flex items-center gap-2 text-blue-600 font-medium hover:text-blue-700 text-sm">
                                    Start Assessment <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        </div>

                        {/* Recent Activity */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <div className="flex items-center justify-between mb-6">
                                <h2 className="text-lg font-bold text-gray-900">Recent Activity</h2>
                                <Link href="/profile" className="text-sm text-blue-600 hover:underline">View All</Link>
                            </div>

                            <div className="relative space-y-8 before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent">
                                {recentActivity.map((item, idx) => (
                                    <div key={item.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-full border border-white bg-slate-50 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                                            <item.icon className={`w-5 h-5 ${item.color}`} />
                                        </div>
                                        <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition-shadow">
                                            <div className="flex items-center justify-between space-x-2 mb-1">
                                                <div className="font-bold text-gray-900 text-sm">{item.title}</div>
                                                <time className="font-caveat font-medium text-xs text-gray-400">{item.date}</time>
                                            </div>
                                            <div className="text-gray-500 text-xs">
                                                {item.type === 'chat' && 'AI Consultation'}
                                                {item.type === 'report' && 'Lab Report Analysis'}
                                                {item.type === 'hospital' && 'Location Search'}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {recentActivity.length === 0 && (
                                <div className="text-center py-8">
                                    <p className="text-gray-400 text-sm">No recent activity</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
