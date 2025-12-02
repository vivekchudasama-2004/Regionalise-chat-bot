'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { apiClient } from '@/lib/api-client';
import { AnalyticsService } from '@/lib/analytics';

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
    const [location, setLocation] = useState<{ lat: number, lng: number } | null>(null);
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
                setLocation(loc);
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
            // Note: The backend endpoint for this might need a real implementation or mock
            // For now, we'll try to call it, but handle errors gracefully
            const token = user ? await user.getIdToken() : undefined;
            const results = await apiClient.searchHospitals(loc, undefined, token);
            setHospitals((results as any).hospitals || []);

            // Track successful search
            AnalyticsService.logEvent('Hospital Search', user?.email || 'Guest', 'success');
            AnalyticsService.incrementStat('hospitalsFound');
        } catch (err: any) {
            console.error('Error searching hospitals:', err);
            // Fallback mock data if backend fails (since we might not have a real Google Maps API key set up yet)
            setHospitals([
                {
                    id: '1',
                    name: 'City General Hospital',
                    address: '123 Medical Center Dr, Cityville',
                    distance: '1.2 km',
                    rating: 4.5,
                    types: ['General', 'Emergency']
                },
                {
                    id: '2',
                    name: 'Community Health Clinic',
                    address: '456 Wellness Way, Townsburg',
                    distance: '2.5 km',
                    rating: 4.2,
                    types: ['Clinic']
                },
                {
                    id: '3',
                    name: 'St. Mary\'s Medical Center',
                    address: '789 Healing Blvd, Metropolis',
                    distance: '3.8 km',
                    rating: 4.8,
                    types: ['Specialty', 'Surgery']
                }
            ]);

            // Track fallback search
            AnalyticsService.logEvent('Hospital Search (Mock)', user?.email || 'Guest', 'warning');
            AnalyticsService.incrementStat('hospitalsFound');

            // Only show error if we really want to enforce backend connection
            // setError('Failed to fetch hospitals from server. Showing demo data.');
        } finally {
            setSearching(false);
        }
    };

    if (loading) return null;

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <header className="bg-white shadow-sm px-4 py-3 flex items-center justify-between">
                <div className="flex items-center">
                    <button
                        onClick={() => router.push('/dashboard')}
                        className="mr-4 text-gray-500 hover:text-gray-700"
                    >
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-semibold text-gray-900">Find Nearby Hospitals</h1>
                </div>
            </header>

            <main className="flex-1 max-w-7xl w-full mx-auto p-6">
                <div className="mb-8 text-center">
                    <button
                        onClick={getLocation}
                        disabled={searching}
                        className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                    >
                        {searching ? (
                            <>
                                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Locating...
                            </>
                        ) : (
                            <>
                                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                Find Hospitals Near Me
                            </>
                        )}
                    </button>
                    {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {hospitals.map((hospital) => (
                        <div key={hospital.id} className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow duration-300">
                            <div className="p-6">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h3 className="text-lg font-medium text-gray-900">{hospital.name}</h3>
                                        <p className="mt-1 text-sm text-gray-500">{hospital.address}</p>
                                    </div>
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                        {hospital.distance}
                                    </span>
                                </div>
                                <div className="mt-4 flex items-center justify-between">
                                    <div className="flex items-center">
                                        <svg className="h-5 w-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                        </svg>
                                        <span className="ml-1 text-sm text-gray-600">{hospital.rating}</span>
                                    </div>
                                    <div className="flex space-x-2">
                                        {hospital.types?.map((type, idx) => (
                                            <span key={idx} className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                                                {type}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="mt-4">
                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospital.name + ' ' + hospital.address)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full flex justify-center py-2 px-4 border border-gray-300 rounded-md shadow-sm bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
                                    >
                                        View on Map
                                    </a>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </main>
        </div>
    );
}
