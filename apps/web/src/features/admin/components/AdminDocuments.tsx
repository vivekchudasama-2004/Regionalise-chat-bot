'use client';

import { UploadCloud, CheckCircle, AlertTriangle, FileText, File as FileIcon, Trash2 } from 'lucide-react';

interface Props {
    documents: { name: string; size: number; type: string }[];
    uploading: boolean;
    uploadStatus: { type: 'success' | 'error'; message: string } | null;
    onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onDelete: (filename: string) => void;
    t: (key: any, params?: any) => string;
}

export default function AdminDocuments({ documents, uploading, uploadStatus, onUpload, onDelete, t }: Props) {
    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flat-card p-8 rounded-2xl border border-white/5">
                <div className="flex items-start justify-between mb-6">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.documents.upload.title')}</h3>
                        <p className="text-neutral-400 mt-1">{t('admin.documents.upload.subtitle')}</p>
                    </div>
                    <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 border border-indigo-500/20">
                        <UploadCloud className="w-6 h-6" />
                    </div>
                </div>

                <div className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all cursor-pointer relative group">
                    <input
                        type="file"
                        onChange={onUpload}
                        accept=".pdf,.txt,.csv"
                        multiple
                        disabled={uploading}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        aria-label={t('admin.documents.upload.title')}
                    />
                    <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform group-hover:bg-indigo-500/20">
                            <UploadCloud className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{t('admin.documents.upload.dropzone.main')}</p>
                            <p className="text-sm text-neutral-500 mt-1">{t('admin.documents.upload.dropzone.sub')}</p>
                        </div>
                    </div>
                </div>

                {uploading && (
                    <div className="mt-4 flex items-center gap-3 text-indigo-300 bg-indigo-500/10 px-4 py-3 rounded-xl animate-pulse border border-indigo-500/20" role="status" aria-live="polite">
                        <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                        <span className="font-medium">{t('admin.documents.upload.processing')}</span>
                    </div>
                )}

                {uploadStatus && (
                    <div
                        role={uploadStatus.type === 'error' ? 'alert' : 'status'}
                        className={`mt-4 px-4 py-3 rounded-xl flex items-center gap-3 ${uploadStatus.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}
                    >
                        {uploadStatus.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                        <span className="font-medium">{uploadStatus.message}</span>
                    </div>
                )}
            </div>

            <div className="flat-card rounded-2xl border border-white/5 overflow-hidden">
                <div className="p-6 border-b border-white/5">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.documents.list.title')}</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white/5 border-b border-white/5">
                            <tr>
                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">{t('admin.documents.list.table.name')}</th>
                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">{t('admin.documents.list.table.type')}</th>
                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider">{t('admin.documents.list.table.size')}</th>
                                <th className="px-6 py-4 text-xs font-bold text-neutral-400 uppercase tracking-wider text-right">{t('admin.documents.list.table.actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {documents.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center text-neutral-600">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center text-neutral-700">
                                                <FileIcon className="w-6 h-6" />
                                            </div>
                                            <p>{t('admin.documents.list.empty')}</p>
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
                                                <span className="text-sm font-semibold text-slate-900 dark:text-white">{doc.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-neutral-300 uppercase tracking-wide border">
                                                {doc.type}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-neutral-400 font-medium font-mono">
                                            {(doc.size / 1024).toFixed(2)} KB
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                onClick={() => onDelete(doc.name)}
                                                className="p-2 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                                                title="Delete File"
                                                aria-label={`Delete ${doc.name}`}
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
    );
}

