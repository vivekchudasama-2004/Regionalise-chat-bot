'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import {
    LayoutDashboard, Users, BarChart3, Settings, LogOut,
    Activity, Shield, Search, Bell, Menu, X, CheckCircle, AlertTriangle, FileText,
    UploadCloud, Trash2, MoreVertical, ChevronRight, File
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    PieChart, Pie, Cell, LineChart, Line, AreaChart, Area
} from 'recharts';
import {
    generateMockUsers, mockUserGrowth, AdminStats, ActivityLog
} from '@/lib/admin-data';
import { AnalyticsService } from '@/lib/analytics';
import { User } from '@/types';

export default function AdminDashboard() {
    const { user, loading, logout, isAdmin } = useAuth();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'analytics' | 'documents'>('overview');
    const [users, setUsers] = useState<User[]>([]);
    const [logs, setLogs] = useState<ActivityLog[]>([]);
    const [stats, setStats] = useState<AdminStats>({
        totalUsers: 0,
        activeUsers: 0,
        totalChats: 0,
        systemHealth: 'healthy'
    });
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [uploading, setUploading] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
    const [documents, setDocuments] = useState<{ name: string, size: number, type: string }[]>([]);

    const fetchDocuments = async () => {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/ingest/files');
            if (response.ok) {
                const data = await response.json();
                setDocuments(data);
            }
        } catch (error) {
            console.error('Failed to fetch documents:', error);
        }
    };

    useEffect(() => {
        if (activeTab === 'documents') {
            fetchDocuments();
        }
    }, [activeTab]);

    useEffect(() => {
        if (!loading) {
            if (!user || !isAdmin) {
                router.push('/dashboard');
            } else {
                // Load real data from AnalyticsService
                const mockUsers = generateMockUsers(50); // Keep mock users for now as we don't have a real DB
                setUsers(mockUsers);

                // Get real logs and stats
                setLogs(AnalyticsService.getLogs());
                setStats(AnalyticsService.getStats());
            }
        }
    }, [user, loading, isAdmin, router]);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        setUploading(true);
        setUploadStatus(null);

        const formData = new FormData();
        // Append all files with the same key 'files' which FastAPI will interpret as a list
        Array.from(files).forEach(file => {
            formData.append('files', file);
        });

        try {
            const response = await fetch('http://127.0.0.1:8000/api/ingest/upload', {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || 'Upload failed');
            }

            setUploadStatus({ type: 'success', message: data.message });
            fetchDocuments();
        } catch (error: any) {
            setUploadStatus({ type: 'error', message: error.message });
        } finally {
            setUploading(false);
            // Reset input
            if (e.target) e.target.value = '';
        }
    };

    const handleDelete = async (filename: string) => {
        if (!confirm(`Are you sure you want to delete ${filename}?`)) return;

        try {
            const response = await fetch(`http://127.0.0.1:8000/api/ingest/files/${filename}`, {
                method: 'DELETE',
            });

            if (response.ok) {
                fetchDocuments();
            } else {
                const data = await response.json();
                alert(data.detail || 'Failed to delete file');
            }
        } catch (error) {
            console.error('Error deleting file:', error);
            alert('Error deleting file');
        }
    };

    if (loading || !user || !isAdmin) return null;

    const COLORS = ['#818cf8', '#34d399', '#f472b6', '#fbbf24', '#a78bfa'];

    const filteredUsers = users.filter(u =>
        u.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-black font-sans text-white flex selection:bg-indigo-500/30">
            {/* Sidebar */}
            <aside className={`
                fixed inset-y-0 left-0 z-50 w-72 bg-black border-r border-white/5 text-white transform transition-transform duration-300 ease-in-out
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0
            `}>
                <div className="h-full flex flex-col">
                    <div className="p-6 flex items-center gap-3 border-b border-white/5">
                        <div className="w-10 h-10 bg-indigo-500/10 rounded-xl flex items-center justify-center border border-indigo-500/20 shadow-[0_0_15px_rgba(99,102,241,0.3)]">
                            <Shield className="w-6 h-6 text-indigo-400" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold tracking-tight">Admin Console</h1>
                            <p className="text-[10px] text-neutral-500 uppercase tracking-widest">Health Assistant AI</p>
                        </div>
                    </div>

                    <nav className="flex-1 p-4 space-y-1">
                        {[
                            { id: 'overview', icon: LayoutDashboard, label: 'Overview' },
                            { id: 'users', icon: Users, label: 'User Management' },
                            { id: 'analytics', icon: BarChart3, label: 'Analytics' },
                            { id: 'documents', icon: FileText, label: 'Documents' },
                        ].map((item) => (
                            <button
                                key={item.id}
                                onClick={() => setActiveTab(item.id as any)}
                                className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all duration-200 ${activeTab === item.id
                                    ? 'bg-white/10 text-white shadow-lg shadow-white/5 border border-white/5'
                                    : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                                    }`}
                            >
                                <item.icon className={`w-5 h-5 ${activeTab === item.id ? 'text-white' : 'text-neutral-500'}`} />
                                {item.label}
                                {activeTab === item.id && <ChevronRight className="w-4 h-4 ml-auto opacity-50" />}
                            </button>
                        ))}
                    </nav>

                    <div className="p-4 border-t border-white/5">
                        <button
                            onClick={() => logout()}
                            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                        >
                            <LogOut className="w-5 h-5" />
                            Sign Out
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden bg-black relative">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />

                {/* Header */}
                <header className="bg-black/40 backdrop-blur-xl border-b border-white/5 h-20 flex items-center justify-between px-8 z-10 sticky top-0">
                    <div className="flex items-center gap-4">
                        <button
                            className="md:hidden p-2 text-neutral-400 hover:bg-white/5 rounded-lg transition-colors"
                            onClick={() => setSidebarOpen(!sidebarOpen)}
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                        <h2 className="text-xl font-bold text-white tracking-tight">
                            {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
                        </h2>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 text-emerald-400 rounded-full text-xs font-medium border border-emerald-500/20">
                            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                            System Operational
                        </div>
                        <div className="h-8 w-px bg-white/10"></div>
                        <div className="flex items-center gap-3">
                            <div className="text-right hidden sm:block">
                                <p className="text-sm font-semibold text-white">Admin User</p>
                                <p className="text-xs text-neutral-500">Super Admin</p>
                            </div>
                            <div className="w-10 h-10 bg-indigo-500/20 rounded-full flex items-center justify-center text-indigo-400 font-bold border border-white/10 shadow-inner">
                                A
                            </div>
                        </div>
                    </div>
                </header>

                {/* Content Scroll Area */}
                <main className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                    {activeTab === 'overview' && (
                        <div className="space-y-8 animate-fade-in-up">
                            {/* Stats Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                {[
                                    { label: 'Total Users', value: stats.totalUsers, icon: Users, color: 'blue', change: '+12%' },
                                    { label: 'Active Users', value: stats.activeUsers, icon: Activity, color: 'emerald', change: '+5%' },
                                    { label: 'Total Chats', value: stats.totalChats, icon: BarChart3, color: 'violet', change: '+24%' },
                                    { label: 'System Uptime', value: '99.9%', icon: Shield, color: 'amber', change: 'Stable' },
                                ].map((stat, i) => (
                                    <div key={i} className="glass-card-dark p-6 rounded-2xl hover:bg-white/5 transition-colors group border border-white/5">
                                        <div className="flex items-center justify-between mb-4">
                                            <div className={`p-3 rounded-xl bg-${stat.color}-500/10 text-${stat.color}-400 group-hover:scale-110 transition-transform`}>
                                                <stat.icon className="w-6 h-6" />
                                            </div>
                                            <span className={`text-xs font-semibold px-2 py-1 rounded-full bg-${stat.color}-500/10 text-${stat.color}-400 border border-${stat.color}-500/10`}>
                                                {stat.change}
                                            </span>
                                        </div>
                                        <h3 className="text-3xl font-bold text-white mb-1">{stat.value.toLocaleString()}</h3>
                                        <p className="text-neutral-500 text-sm font-medium">{stat.label}</p>
                                    </div>
                                ))}
                            </div>

                            {/* Recent Activity Log */}
                            <div className="glass-card-dark rounded-2xl border border-white/5 overflow-hidden">
                                <div className="p-6 border-b border-white/5 flex items-center justify-between">
                                    <h3 className="text-lg font-bold text-white">Recent System Activity</h3>
                                    <button className="text-sm text-indigo-400 font-medium hover:text-indigo-300">View All</button>
                                </div>
                                <div className="divide-y divide-white/5">
                                    {logs.map((log) => (
                                        <div key={log.id} className="p-5 flex items-center justify-between hover:bg-white/5 transition-colors group">
                                            <div className="flex items-center gap-4">
                                                <div className={`w-2 rounded-full h-2 ${log.type === 'success' ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' :
                                                    log.type === 'warning' ? 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]' : 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]'
                                                    }`}></div>
                                                <div>
                                                    <p className="text-sm font-semibold text-white group-hover:text-indigo-400 transition-colors">{log.action}</p>
                                                    <p className="text-xs text-neutral-500">by {log.user}</p>
                                                </div>
                                            </div>
                                            <span className="text-xs font-medium text-neutral-500 font-mono">{log.timestamp.toLocaleTimeString()}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'users' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <div className="flex flex-col sm:flex-row justify-between gap-4 glass-card-dark p-4 rounded-2xl border border-white/5">
                                <div className="relative flex-1 max-w-md">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
                                    <input
                                        type="text"
                                        placeholder="Search users by name or email..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/10 bg-black/40 text-white placeholder-neutral-600 focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 outline-none transition-all"
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <button className="px-4 py-2.5 bg-white text-black rounded-xl font-medium hover:bg-neutral-200 transition-colors shadow-lg shadow-white/5">
                                        Add User
                                    </button>
                                </div>
                            </div>

                            <div className="glass-card-dark rounded-2xl border border-white/5 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead className="bg-white/5 border-b border-white/5">
                                            <tr>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">User Profile</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Role</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Status</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Joined Date</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Last Active</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {filteredUsers.map((u) => (
                                                <tr key={u.uid} className="hover:bg-white/5 transition-colors group">
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-4">
                                                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow-md border border-white/10">
                                                                {u.displayName?.[0] || 'U'}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-semibold text-white">{u.displayName}</p>
                                                                <p className="text-xs text-neutral-500">{u.email}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`px-3 py-1 rounded-full text-xs font-bold border capitalize ${u.role === 'admin'
                                                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                                            : 'bg-neutral-500/10 text-neutral-400 border-neutral-500/20'
                                                            }`}>
                                                            {u.role}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex w-fit items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                                            Active
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-neutral-400 font-medium font-mono">
                                                        {new Date(u.createdAt).toLocaleDateString()}
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-neutral-400 font-medium font-mono">
                                                        {new Date(u.lastActive).toLocaleDateString()}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <button className="p-2 text-neutral-500 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                                            <MoreVertical className="w-4 h-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'analytics' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Feature Usage Chart */}
                                <div className="glass-card-dark p-6 rounded-2xl border border-white/5">
                                    <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                                        <PieChart className="w-5 h-5 text-indigo-400" />
                                        Feature Usage
                                    </h3>
                                    <div className="h-80">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={AnalyticsService.getFeatureUsage() as any}
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={80}
                                                    outerRadius={110}
                                                    paddingAngle={5}
                                                    dataKey="value"
                                                    stroke="none"
                                                >
                                                    {AnalyticsService.getFeatureUsage().map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: '#171717', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }}
                                                    itemStyle={{ color: '#e5e5e5' }}
                                                />
                                                <Legend iconType="circle" />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>

                                {/* User Growth Chart */}
                                <div className="glass-card-dark p-6 rounded-2xl border border-white/5">
                                    <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                                        <Activity className="w-5 h-5 text-emerald-400" />
                                        User Growth
                                    </h3>
                                    <div className="h-80">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={mockUserGrowth}>
                                                <defs>
                                                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                                                        <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                                                    </linearGradient>
                                                </defs>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#262626" />
                                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 12 }} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 12 }} />
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: '#171717', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }}
                                                    itemStyle={{ color: '#e5e5e5' }}
                                                />
                                                <Area type="monotone" dataKey="value" stroke="#818cf8" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>

                                {/* Top Keywords Chart */}
                                <div className="glass-card-dark p-6 rounded-2xl border border-white/5 lg:col-span-2">
                                    <h3 className="text-lg font-bold text-white mb-6">Top Chat Keywords</h3>
                                    <div className="h-80">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={AnalyticsService.getKeywordStats() as any} barSize={40}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#262626" />
                                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 12 }} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 12 }} />
                                                <Tooltip
                                                    cursor={{ fill: '#262626' }}
                                                    contentStyle={{ backgroundColor: '#171717', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }}
                                                    itemStyle={{ color: '#e5e5e5' }}
                                                />
                                                <Bar dataKey="value" fill="#34d399" radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'documents' && (
                        <div className="space-y-6 animate-fade-in-up">
                            {/* Upload Section */}
                            <div className="glass-card-dark p-8 rounded-2xl border border-white/5">
                                <div className="flex items-start justify-between mb-6">
                                    <div>
                                        <h3 className="text-lg font-bold text-white">Upload Knowledge Base</h3>
                                        <p className="text-neutral-400 mt-1">
                                            Upload PDF, TXT, or CSV files to be ingested into the RAG system.
                                        </p>
                                    </div>
                                    <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 border border-indigo-500/20">
                                        <UploadCloud className="w-6 h-6" />
                                    </div>
                                </div>

                                <div className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all cursor-pointer relative group">
                                    <input
                                        type="file"
                                        onChange={handleFileUpload}
                                        accept=".pdf,.txt,.csv"
                                        multiple
                                        disabled={uploading}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                    />
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform group-hover:bg-indigo-500/20">
                                            <UploadCloud className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <p className="font-semibold text-white">Click to upload or drag and drop</p>
                                            <p className="text-sm text-neutral-500 mt-1">PDF, TXT, or CSV (max 200MB)</p>
                                        </div>
                                    </div>
                                </div>

                                {uploading && (
                                    <div className="mt-4 flex items-center gap-3 text-indigo-300 bg-indigo-500/10 px-4 py-3 rounded-xl animate-pulse border border-indigo-500/20">
                                        <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin"></div>
                                        <span className="font-medium">Uploading and processing document...</span>
                                    </div>
                                )}

                                {uploadStatus && (
                                    <div className={`mt-4 px-4 py-3 rounded-xl flex items-center gap-3 ${uploadStatus.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                                        {uploadStatus.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                                        <span className="font-medium">{uploadStatus.message}</span>
                                    </div>
                                )}
                            </div>

                            {/* File List Section */}
                            <div className="glass-card-dark rounded-2xl border border-white/5 overflow-hidden">
                                <div className="p-6 border-b border-white/5">
                                    <h3 className="text-lg font-bold text-white">Uploaded Documents</h3>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead className="bg-white/5 border-b border-white/5">
                                            <tr>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">File Name</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Type</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">Size</th>
                                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {documents.length === 0 ? (
                                                <tr>
                                                    <td colSpan={4} className="px-6 py-12 text-center text-neutral-600">
                                                        <div className="flex flex-col items-center gap-3">
                                                            <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center text-neutral-700">
                                                                <File className="w-6 h-6" />
                                                            </div>
                                                            <p>No documents uploaded yet.</p>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ) : (
                                                documents.map((doc, index) => (
                                                    <tr key={index} className="hover:bg-white/5 transition-colors group">
                                                        <td className="px-6 py-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400 group-hover:text-white group-hover:bg-indigo-500 transition-colors">
                                                                    <FileText className="w-5 h-5" />
                                                                </div>
                                                                <span className="text-sm font-semibold text-white">{doc.name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-white/10 text-neutral-300 uppercase tracking-wide border border-white/5">
                                                                {doc.type}
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 text-sm text-neutral-400 font-medium font-mono">
                                                            {(doc.size / 1024).toFixed(2)} KB
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <button
                                                                onClick={() => handleDelete(doc.name)}
                                                                className="p-2 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                                                                title="Delete File"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
