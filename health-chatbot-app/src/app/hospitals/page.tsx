'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';
import Sidebar from '@/components/Sidebar';
import { MapPin, Search, Star, ArrowLeft, Loader2, Navigation, ExternalLink, Activity } from 'lucide-react';
import { Meteors } from '@/components/ui/Meteors';

interface Hospital {
    id: string;
    name: string;
    address: string;
    distance?: string;
    rating?: number;
    types?: string[];
}

export default function HospitalsPage() {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [searching, setSearching] = useState(false);
    const [hospitals, setHospitals] = useState<Hospital[]>([]);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) {
                setUser(user);
            } else {
                router.push('/login');
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [router]);

    const getLocation = () => {
        if (!navigator.geolocation) {
            setError('Geolocation is not supported by your browser');
            return;
        }

        setSearching(true);
        setError(null);

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const loc = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                searchHospitals(loc);
            },
            (err) => {
                setError('Unable to retrieve your location. Please enable location services.');
                setSearching(false);
            }
        );
    };

    const searchHospitals = async (loc: { lat: number, lng: number }) => {
        try {
            await new Promise(resolve => setTimeout(resolve, 1500)); // Mock delay
            setHospitals([
                {
                    id: '1',
                    name: 'City General Hospital',
                    address: '123 Medical Center Dr, Cityville',
                    distance: '1.2 km',
                    rating: 4.8,
                    types: ['General', 'Emergency']
                },
                {
                    id: '2',
                    name: 'St. Mary\'s Medical Center',
                    address: '789 Healing Blvd, Metropolis',
                    distance: '3.8 km',
                    rating: 4.6,
                    types: ['Specialty', 'Surgery']
                },
                {
                    id: '3',
                    name: 'Community Health Clinic',
                    address: '456 Wellness Way, Townsburg',
                    distance: '2.5 km',
                    rating: 4.2,
                    types: ['Clinic']
                }
            ]);
        } catch (err) {
            setError("Failed to fetch hospitals.");
        } finally {
            setSearching(false);
        }
    };

    if (loading) return null;

    return (
        <div className="min-h-screen bg-black text-white font-sans flex">
            <Sidebar />

            <main className="lg:pl-64 w-full min-h-screen relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />

                {/* Header */}
                <header className="bg-black/50 backdrop-blur-xl border-b border-white/5 px-8 py-6 sticky top-0 z-20">
                    <div>
                        <h1 className="text-xl font-bold text-white">Find Nearby Hospitals</h1>
                        <p className="text-sm text-neutral-400">Locate accredited medical facilities near you.</p>
                    </div>
                </header>

                <div className="max-w-7xl mx-auto p-8">
                    {/* Search Button */}
                    <div className="mb-12 text-center py-10 rounded-3xl glass-card-dark border border-white/10 relative overflow-hidden">
                        <Meteors number={10} />
                        <div className="relative z-10">
                            <h2 className="text-2xl font-bold text-white mb-4">Emergency or Checkup?</h2>
                            <p className="text-neutral-400 mb-8">Find the best care in seconds.</p>

                            <button
                                onClick={getLocation}
                                disabled={searching}
                                className="inline-flex items-center px-8 py-4 
                                    bg-white text-black
                                    text-base font-bold rounded-xl 
                                    shadow-[0_0_20px_-5px_rgba(255,255,255,0.4)]
                                    hover:scale-105
                                    disabled:opacity-50 disabled:hover:scale-100
                                    transition-all duration-200"
                            >
                                {searching ? (
                                    <>
                                        <Loader2 className="animate-spin -ml-1 mr-3 h-5 w-5" />
                                        Locating...
                                    </>
                                ) : (
                                    <>
                                        <Navigation className="w-5 h-5 mr-2" />
                                        Find Hospitals Near Me
                                    </>
                                )}
                            </button>
                            {error && (
                                <p className="mt-4 text-sm text-red-400">{error}</p>
                            )}
                        </div>
                    </div>

                    {/* Hospital Cards Grid */}
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {hospitals.map((hospital) => (
                            <div
                                key={hospital.id}
                                className="glass-card-dark rounded-2xl overflow-hidden hover:bg-white/5 transition-colors border border-white/5 group relative"
                            >
                                <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-purple-500/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                                <div className="p-6 relative z-10">
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center border border-white/10 text-white">
                                            <Activity className="w-5 h-5" />
                                        </div>
                                        <span className="flex items-center gap-1 text-xs font-mono text-neutral-400 bg-black/50 px-2 py-1 rounded-full border border-white/5">
                                            <Navigation className="w-3 h-3" />
                                            {hospital.distance}
                                        </span>
                                    </div>

                                    <h3 className="text-lg font-bold text-white mb-1">{hospital.name}</h3>
                                    <p className="text-sm text-neutral-400 line-clamp-2 mb-4">{hospital.address}</p>

                                    <div className="flex items-center gap-2 mb-6">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <Star
                                                key={star}
                                                className={`w-3 h-3 ${star <= (hospital.rating || 0) ? 'text-white fill-white' : 'text-neutral-700'}`}
                                            />
                                        ))}
                                        <span className="text-xs text-neutral-500 ml-1">{hospital.rating}</span>
                                    </div>

                                    <div className="flex gap-2">
                                        {hospital.types?.map((type, idx) => (
                                            <span
                                                key={idx}
                                                className="text-[10px] font-medium uppercase tracking-wider text-neutral-400 
                                                    bg-white/5 px-2 py-1 rounded border border-white/5"
                                            >
                                                {type}
                                            </span>
                                        ))}
                                    </div>

                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospital.name + ' ' + hospital.address)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-6 w-full flex items-center justify-center gap-2 py-3 px-4 
                                            bg-white text-black rounded-xl text-sm font-bold
                                            hover:bg-neutral-200 transition-colors opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 duration-300"
                                    >
                                        View on Map
                                        <ArrowRight className="w-4 h-4" />
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );
}
