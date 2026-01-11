'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import Sidebar from '@/components/Sidebar';
import { MapPin, Star, Loader2, Navigation, Activity, ExternalLink, Search as SearchIcon } from 'lucide-react';

interface Hospital {
    id: string;
    name: string;
    address: string;
    distance?: string;
    rating?: number;
    types?: string[];
}

export default function HospitalsPage() {
    const { user, loading } = useAuth();
    const { t } = useLanguage();
    const [searching, setSearching] = useState(false);
    const [hospitals, setHospitals] = useState<Hospital[]>([]);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    const getLocation = () => {
        if (!navigator.geolocation) {
            setError(t('hospitals.search.error.geolocation'));
            return;
        }

        setSearching(true);
        setError(null);

        navigator.geolocation.getCurrentPosition(
            (position) => {
                searchHospitals({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                });
            },
            () => {
                setError(t('hospitals.search.error.location_services'));
                setSearching(false);
            }
        );
    };

    const searchHospitals = async (loc: { lat: number, lng: number }) => {
        setSearching(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            params.append('lat', loc.lat.toString());
            params.append('lng', loc.lng.toString());
            params.append('limit', '50');

            const res = await fetch(`http://localhost:8001/api/hospitals?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch hospitals');

            const data = await res.json();

            if (data.length === 0) {
                setError('No hospitals found nearby.');
                setHospitals([]);
            } else {
                // Map API response to UI model
                const mappedHospitals = data.map((item: any) => ({
                    id: item.Sr_No || Math.random().toString(),
                    name: item.name || item.Hospital_Name,
                    address: item.address || item.Address_Original_First_Line,
                    distance: item.distance_text || 'Unknown',
                    // Rating removed
                    types: [item.category || item.Spl_Category || 'General']
                }));
                setHospitals(mappedHospitals);
            }
        } catch (err) {
            console.error(err);
            setError(t('hospitals.search.error.fetch'));
            // Fallback for demo if API fails? No, better to show error.
        } finally {
            setSearching(false);
        }
    };

    if (loading) return null;

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#080c14] font-sans text-foreground transition-colors duration-500">
            <Sidebar />

            <main className="lg:pl-64 min-h-screen relative overflow-hidden bg-grid-pattern">
                {/* Header */}
                <header className="px-6 lg:px-8 py-5 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 sticky top-0 z-20">
                    <div className="max-w-6xl mx-auto">
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
                            <MapPin className="w-5 h-5 text-teal-500 dark:text-teal-400" />
                            {t('hospitals.title')}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('hospitals.subtitle')}</p>
                    </div>
                </header>

                <div className="max-w-6xl mx-auto p-6 lg:p-8 space-y-8">
                    {/* Search Card */}
                    <div className="glass-card p-10 text-center stat-card-teal backdrop-blur-md">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-electric-blue flex items-center justify-center mx-auto mb-6 shadow-lg shadow-teal-500/25">
                            <Navigation className="w-8 h-8 text-white" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">{t('hospitals.search.title')}</h2>
                        <p className="text-slate-500 dark:text-slate-400 mb-8">{t('hospitals.search.subtitle')}</p>

                        <button
                            onClick={getLocation}
                            disabled={searching}
                            className="btn-gradient-primary text-white shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30 inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all"
                        >
                            {searching ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>{t('hospitals.search.button.locating')}</span>
                                </>
                            ) : (
                                <>
                                    <SearchIcon className="w-5 h-5" />
                                    <span>{t('hospitals.search.button.find')}</span>
                                </>
                            )}
                        </button>

                        {error && (
                            <p className="mt-4 text-sm text-red-500 dark:text-red-400">{error}</p>
                        )}
                    </div>

                    {/* Hospital Cards Grid */}
                    {hospitals.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {hospitals.map((hospital) => (
                                <div
                                    key={hospital.id}
                                    className="glass-card stat-card-blue p-6 hover:translate-y-[-2px] transition-transform duration-300"
                                >
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/10 to-teal-500/10 border border-blue-500/20 flex items-center justify-center">
                                            <Activity className="w-6 h-6 text-teal-600 dark:text-teal-400" />
                                        </div>
                                        <span className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-200 dark:border-teal-500/20">
                                            <Navigation className="w-3 h-3" />
                                            {hospital.distance}
                                        </span>
                                    </div>

                                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{hospital.name}</h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mb-4">{hospital.address}</p>

                                    {/* Rating Removed */}

                                    <div className="flex flex-wrap gap-2 mb-6">
                                        {hospital.types?.map((type, idx) => (
                                            <span
                                                key={idx}
                                                className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/5 px-2.5 py-1 rounded-full border border-slate-200 dark:border-white/10"
                                            >
                                                {type}
                                            </span>
                                        ))}
                                    </div>

                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospital.name + ' ' + hospital.address)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full btn-gradient-primary text-white shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 flex items-center justify-center gap-2 text-sm px-4 py-2.5 rounded-xl font-medium transition-all"
                                    >
                                        <span>{t('hospitals.card.view_map')}</span>
                                        <ExternalLink className="w-4 h-4" />
                                    </a>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
