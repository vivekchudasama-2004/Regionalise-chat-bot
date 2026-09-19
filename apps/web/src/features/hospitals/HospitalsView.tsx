'use client';

import { useState, useEffect, useCallback, useRef, useEffectEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/model/auth-context';
import CommandShell from '@/components/navigation/CommandShell';
import './hospitals-console.css';
import {
    Star, Loader2, Navigation, Activity,
    Phone, Map as MapIcon, Locate, X
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import toast from 'react-hot-toast';
import { googleMapsKey } from '@/shared/lib/config/env';

// The whole @react-google-maps/api dependency lives in HospitalMap, loaded
// client-side only (SSR off) so the hospitals route bundle stays lean.
const HospitalMap = dynamic(() => import('@/features/hospitals/components/HospitalMap'), {
    ssr: false,
});

interface Hospital {
    id: string;
    place_id: string;
    name: string;
    address: string;
    location: google.maps.LatLngLiteral;
    rating?: number;
    user_ratings_total?: number;
    photos?: string[];
    types?: string[];
    isOpen?: boolean;
    phone?: string;
    website?: string;
    formatted_phone_number?: string;
}

const defaultCenter = {
    lat: 28.6139,
    lng: 77.2090
};

// Updated Filters
const HOSPITAL_TYPES = [
    { id: 'hospital', label: 'All' },
    { id: 'dental', label: 'Dentist', keyword: 'dentist' },
    { id: 'eye_care', label: 'Eye Care', keyword: 'eye hospital' },
    { id: 'cardiology', label: 'Heart', keyword: 'cardiology' },
    { id: 'pediatric', label: 'Pediatric', keyword: 'pediatric' },
    { id: 'orthopedic', label: 'Ortho', keyword: 'orthopedic' },
    { id: 'maternity', label: 'Maternity', keyword: 'maternity' },
    { id: 'pharmacy', label: 'Pharmacy', keyword: 'pharmacy' },
];

// M3 dense-data cap: never accumulate more than one screenful of Places results.
const MAX_RESULTS = 50;

export default function HospitalsPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();

    // Maps is optional: without a key the list still works, the map panel
    // explains itself instead of failing opaquely on an empty-string key.
    const mapsKey = googleMapsKey();

    const [searching, setSearching] = useState(false);
    const [mapApiLoaded, setMapApiLoaded] = useState(false);

    // State
    const [hospitals, setHospitals] = useState<Hospital[]>([]);
    const [selectedType, setSelectedType] = useState('hospital');
    const [radius, setRadius] = useState(3000);
    const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
    const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
    const [map, setMap] = useState<google.maps.Map | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [showMapMobile, setShowMapMobile] = useState(false);

    // Scroll ref for list
    const listTopRef = useRef<HTMLDivElement>(null);
    const nextPageTokenRef = useRef<google.maps.places.PlaceSearchPagination | null>(null);
    const resultCountRef = useRef(0);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    // Initial load - Get location once map is ready
    // M3: no auto-geolocation. Browsers treat it as a non-gesture call and
    // may block it; the user taps "Enable location" (see empty-state CTA).
    const [locationRequested, setLocationRequested] = useState(false);

    const onLoad = useCallback((mapInstance: google.maps.Map) => {
        setMap(mapInstance);
    }, []);

    const onUnmount = useCallback(() => {
        setMap(null);
    }, []);

    const fetchHospitalDetails = async (service: google.maps.places.PlacesService, placeId: string): Promise<Partial<Hospital>> => {
        return new Promise((resolve) => {
            service.getDetails(
                {
                    placeId: placeId,
                    fields: ['opening_hours', 'formatted_phone_number', 'website', 'photos']
                },
                (place, status) => {
                    if (status === google.maps.places.PlacesServiceStatus.OK && place) {
                        const photos = place.photos?.map(photo => photo.getUrl({ maxWidth: 400 })).filter(url => url !== undefined) as string[];
                        resolve({
                            isOpen: place.opening_hours?.isOpen(),
                            phone: place.formatted_phone_number,
                            website: place.website,
                            photos: photos,
                            formatted_phone_number: place.formatted_phone_number
                        });
                    } else {
                        resolve({});
                    }
                }
            );
        });
    };

    const searchNearbyHospitals = useCallback((location: google.maps.LatLngLiteral, typeId: string, searchRadius: number) => {
        if (!map) return;

        setSearching(true);
        setError(null);
        setSelectedHospital(null);
        setHospitals([]);
        nextPageTokenRef.current = null;
        resultCountRef.current = 0;

        // Scroll to top of list
        if (listTopRef.current) listTopRef.current.scrollTop = 0;

        const service = new google.maps.places.PlacesService(map);
        const typeConfig = HOSPITAL_TYPES.find(t => t.id === typeId);
        const keyword = typeConfig?.keyword;

        const request: google.maps.places.PlaceSearchRequest = {
            location: location,
            radius: searchRadius,
            type: typeId === 'pharmacy' ? 'pharmacy' : 'hospital',
            keyword: keyword
        };

        service.nearbySearch(request, (results, status, pagination) => {
            if (status === google.maps.places.PlacesServiceStatus.OK && results) {
                const mappedResults: Hospital[] = results.map(place => ({
                    id: place.place_id!,
                    place_id: place.place_id!,
                    name: place.name!,
                    address: place.vicinity!,
                    location: {
                        lat: place.geometry!.location!.lat(),
                        lng: place.geometry!.location!.lng()
                    },
                    rating: place.rating,
                    user_ratings_total: place.user_ratings_total,
                    types: place.types,
                    photos: place.photos?.map(p => p.getUrl({ maxWidth: 400 }))
                }));

                const isNewSearch = nextPageTokenRef.current === null;
                const base = isNewSearch ? 0 : resultCountRef.current;
                const room = Math.max(MAX_RESULTS - base, 0);
                const toAdd = mappedResults.slice(0, room);
                resultCountRef.current = base + toAdd.length;
                setHospitals(prev => (isNewSearch ? toAdd : [...prev, ...toAdd]));
                setSearching(false);

                // Stop paginating once the cap is reached; offer radius expand instead.
                if (pagination && pagination.hasNextPage && resultCountRef.current < MAX_RESULTS) {
                    nextPageTokenRef.current = pagination;
                } else {
                    nextPageTokenRef.current = null;
                }

                if (mappedResults.length > 0) {
                    const bounds = new google.maps.LatLngBounds();
                    mappedResults.forEach(h => bounds.extend(h.location));
                    bounds.extend(location);
                    map.fitBounds(bounds);
                }

            } else {
                setHospitals([]);
                setSearching(false);
                if (status === google.maps.places.PlacesServiceStatus.ZERO_RESULTS) {
                    setError("No facilities found matching your criteria.");
                } else {
                    setError("Unable to fetch data.");
                }
            }
        });
    }, [map]);

    // Re-search when Type or Radius changes (declared after searchNearbyHospitals
    // so the effect never references a value declared later in the component).
    // Effect-event wrapper: the search resets component state, which effects
    // must not do synchronously — the event reads latest values on fire.
    const handleSearchParamsChange = useEffectEvent(() => {
        if (userLocation && map) {
            searchNearbyHospitals(userLocation, selectedType, radius);
        }
    });
    useEffect(() => {
        handleSearchParamsChange();
    }, [selectedType, radius, map, userLocation]);

    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            toast.error("Geolocation is not supported");
            return;
        }

        // User-gesture entry point (button tap) — safe to call geolocation here.
        setLocationRequested(true);
        setSearching(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const loc = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                setUserLocation(loc);
                map?.panTo(loc);
                map?.setZoom(14); // Zoom in
            },
            (error) => {
                setSearching(false);
                console.error("Geolocation error:", error);

                let errorMessage = "Unable to retrieve location";
                if (error.code === 1) errorMessage = "Location permission denied. Please enable location services.";
                else if (error.code === 2) errorMessage = "Location unavailable. Check your GPS signal.";
                else if (error.code === 3) errorMessage = "Location request timed out.";

                toast.error(errorMessage);
                setError(errorMessage);
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    };

    const handleHospitalSelect = async (hospital: Hospital) => {
        setSelectedHospital(hospital);

        if (map && hospital.place_id && (hospital.isOpen === undefined || !hospital.phone)) {
            const service = new google.maps.places.PlacesService(map);
            const details = await fetchHospitalDetails(service, hospital.place_id);
            const updatedHospital = { ...hospital, ...details };
            setHospitals(prev => prev.map(h => h.id === hospital.id ? updatedHospital : h));
            setSelectedHospital(updatedHospital);
        }
    };

    // "Show more": prefer true Places pagination (next page of results);
    // falls back to doubling the search radius when no more pages exist.
    // Capped at MAX_RESULTS — beyond that, only radius expand is offered.
    const handleLoadMore = () => {
        if (resultCountRef.current >= MAX_RESULTS) {
            handleExpandRadius();
            return;
        }
        const pagination = nextPageTokenRef.current;
        if (pagination && pagination.hasNextPage) {
            setSearching(true);
            // Places API requires a ~2s pause between page requests
            window.setTimeout(() => pagination.nextPage(), 2000);
        } else {
            handleExpandRadius();
        }
    };

    const handleExpandRadius = () => {
        setRadius(r => Math.min(r * 2, 50000));
    };

    if (authLoading) {
        return (
            <CommandShell active="/hospitals" title="…" eyebrow="Find care">
                <div className="care-state" aria-hidden="true">
                    <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--health-ai-ember)' }} />
                </div>
            </CommandShell>
        );
    }

    return (
        <CommandShell active="/hospitals" bleed>
            <div className="care">
                {/* Results rail */}
                <section className={showMapMobile ? 'care__list care__list--hidden' : 'care__list'} aria-label="Nearby care results">
                    <div className="care__head">
                        <div className="care__titlerow">
                            <h1 className="care__title">
                                Nearby Care
                                <span className="care__radius">{(radius / 1000).toFixed(1)} km</span>
                            </h1>
                            <button onClick={handleGetLocation} disabled={searching} className="care__locate">
                                <Locate className="w-3.5 h-3.5" aria-hidden="true" />
                                My Location
                            </button>
                        </div>
                        <div className="care__filters" role="tablist" aria-label="Facility type">
                            {HOSPITAL_TYPES.map((type) => (
                                <button
                                    key={type.id}
                                    role="tab"
                                    aria-selected={selectedType === type.id}
                                    onClick={() => setSelectedType(type.id)}
                                    className={selectedType === type.id ? 'care__filter care__filter--active' : 'care__filter'}
                                >
                                    {type.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div ref={listTopRef} className="care__results">
                        {error && (
                            <div className="care-state">
                                <p className="care-state__sub">{error}</p>
                                <button onClick={handleExpandRadius} className="care-state__cta">
                                    Try expanding radius
                                </button>
                            </div>
                        )}

                        {searching ? (
                            <>
                                {[...Array(4)].map((_, i) => (
                                    <div key={i} className="care-card" aria-hidden="true">
                                        <div className="care-card__photo animate-pulse" />
                                        <div className="care-card__body">
                                            <p className="care-card__name">&nbsp;</p>
                                            <p className="care-card__addr">&nbsp;</p>
                                        </div>
                                    </div>
                                ))}
                            </>
                        ) : (
                            <>
                                {!userLocation && !locationRequested && hospitals.length === 0 && !error && (
                                    <div className="care-state">
                                        <span className="care-state__orb" aria-hidden="true">
                                            <Locate className="w-7 h-7" />
                                        </span>
                                        <p className="care-state__title">Find care near you</p>
                                        <p className="care-state__sub">Share your location to see nearby hospitals and pharmacies.</p>
                                        <button onClick={handleGetLocation} disabled={searching} className="care-state__cta">
                                            <Locate className="w-4 h-4" aria-hidden="true" />
                                            Enable location
                                        </button>
                                    </div>
                                )}
                                {hospitals.length === 0 && !error && (userLocation || locationRequested) && (
                                    <div className="care-state">
                                        <p className="care-state__title">No results in this area</p>
                                        <p className="care-state__sub">Try widening the search radius.</p>
                                        <button onClick={handleExpandRadius} className="care-state__cta">
                                            Search Wider Area
                                        </button>
                                    </div>
                                )}

                                {hospitals.map((hospital) => (
                                    <article
                                        key={hospital.id}
                                        onClick={() => handleHospitalSelect(hospital)}
                                        className={selectedHospital?.id === hospital.id ? 'care-card care-card--selected' : 'care-card'}
                                    >
                                        <div className="care-card__photo" aria-hidden="true">
                                            {hospital.photos?.[0] ? (
                                                <Image src={hospital.photos[0]} alt="" width={176} height={176} />
                                            ) : (
                                                <Activity className="w-7 h-7 opacity-30" />
                                            )}
                                        </div>
                                        <div className="care-card__body">
                                            <div className="care-card__top">
                                                <h3 className="care-card__name">{hospital.name}</h3>
                                                {hospital.rating && (
                                                    <span className="care-card__rating">
                                                        <Star className="w-3 h-3" aria-hidden="true" style={{ fill: 'currentColor' }} />
                                                        {hospital.rating}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="care-card__addr">{hospital.address}</p>
                                            <div className="care-card__foot">
                                                <span className={hospital.isOpen ? 'care-card__open care-card__open--yes' : 'care-card__open care-card__open--no'}>
                                                    {hospital.isOpen !== undefined ? (hospital.isOpen ? 'Open now' : 'Closed') : `${(radius / 1000).toFixed(1)} km`}
                                                </span>
                                                <span className="care-card__actions">
                                                    {hospital.formatted_phone_number && (
                                                        <a
                                                            href={`tel:${hospital.formatted_phone_number}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="care-call"
                                                            aria-label={`Call ${hospital.name}`}
                                                        >
                                                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                                                        </a>
                                                    )}
                                                    <a
                                                        href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hospital.name + ' ' + hospital.address)}&destination_place_id=${hospital.place_id}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) => e.stopPropagation()}
                                                        className="care-go"
                                                    >
                                                        Navigate <Navigation className="w-3 h-3" aria-hidden="true" />
                                                    </a>
                                                </span>
                                            </div>
                                        </div>
                                    </article>
                                ))}

                                {hospitals.length > 0 && (
                                    <button onClick={handleLoadMore} className="care-more">
                                        Show more locations
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </section>

                {/* Map pane — deferred until the user shares location. */}
                <section className={showMapMobile ? 'care__map care__map--open' : 'care__map'} aria-label="Care map">
                    {showMapMobile && (
                        <button onClick={() => setShowMapMobile(false)} className="care__mapclose" aria-label="Back to list">
                            <X className="w-5 h-5" aria-hidden="true" />
                        </button>
                    )}

                    {!userLocation ? (
                        <div className="care__mapempty">
                            <div className="ck-panel" style={{ maxWidth: 360 }}>
                                <span className="care-state__orb" aria-hidden="true">
                                    <MapIcon className="w-7 h-7" />
                                </span>
                                <p className="care-state__title" style={{ color: 'var(--health-ai-on-night)' }}>Map unlocks with location</p>
                                <p className="care-state__sub">The interactive map loads only once there&apos;s a location to center on.</p>
                                <button onClick={handleGetLocation} disabled={searching} className="care-state__cta">
                                    <Locate className="w-4 h-4" aria-hidden="true" />
                                    Enable location
                                </button>
                            </div>
                        </div>
                    ) : !mapsKey ? (
                        <div className="care__mapempty">
                            <p className="care-state__title" style={{ color: 'var(--health-ai-on-night)' }}>Map unavailable</p>
                            <p className="care-state__sub">Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to enable the map. The list works without it.</p>
                        </div>
                    ) : !mapApiLoaded ? (
                        <div className="care__mapempty">
                            <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--health-ai-ember-soft)' }} aria-hidden="true" />
                        </div>
                    ) : (
                        <HospitalMap
                            apiKey={mapsKey}
                            userLocation={userLocation}
                            defaultCenter={defaultCenter}
                            hospitals={hospitals}
                            selectedHospital={selectedHospital}
                            onMapLoad={onLoad}
                            onMapUnmount={onUnmount}
                            onMarkerClick={handleHospitalSelect}
                            onInfoClose={() => setSelectedHospital(null)}
                            onApiLoaded={() => setMapApiLoaded(true)}
                        />
                    )}
                </section>

                <button onClick={() => setShowMapMobile(!showMapMobile)} className="care__maptoggle">
                    <MapIcon className="w-4 h-4" aria-hidden="true" />
                    {showMapMobile ? 'Show List' : 'Map View'}
                </button>
            </div>
        </CommandShell>
    );
}
