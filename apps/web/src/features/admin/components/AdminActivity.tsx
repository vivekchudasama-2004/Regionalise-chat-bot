'use client';

import { MessageSquare, FileText } from 'lucide-react';
import { formatDate, formatDateTime } from '@/shared/lib/i18n/format';
import type { ActivityItem } from '../model/dashboard-types';

export default function AdminActivity({
    activityLog, loading, language,
}: {
    activityLog: ActivityItem[];
    loading: boolean;
    language: string;
}) {
    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flat-card rounded-2xl border border-white/5 overflow-hidden">
                <div className="p-6 border-b border-white/5 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Full System Activity</h3>
                </div>
                <div className="divide-y divide-white/5" aria-live="polite">
                    {loading ? (
                        <div className="p-8 text-center text-neutral-500">Loading activity...</div>
                    ) : activityLog.length === 0 ? (
                        <div className="p-8 text-center text-neutral-500">No activity found</div>
                    ) : (
                        activityLog.map((log) => (
                            <div key={log.id} className="p-5 flex items-center justify-between hover:bg-white/5 transition-colors group">
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${log.type === 'chat' ? 'bg-blue-500/10 text-blue-400' : 'bg-purple-500/10 text-purple-400'}`}>
                                        {log.type === 'chat' ? <MessageSquare className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{log.action}</p>
                                        <p className="text-xs text-neutral-500">{log.details}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/5 text-neutral-400 uppercase tracking-wider">{log.type}</span>
                                            <span className="text-[10px] text-neutral-600">User: {log.user || 'Unknown'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-xs font-medium text-neutral-400 font-mono block">
                                        {formatDateTime(log.timestamp, language, { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                    <span className="text-[10px] text-neutral-600 font-mono block">{formatDate(log.timestamp, language)}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}

