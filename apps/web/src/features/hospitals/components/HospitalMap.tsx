'use client';

import { useEffect, useRef } from 'react';
import {
  GoogleMap,
  useJsApiLoader,
  Marker,
  InfoWindow,
} from '@react-google-maps/api';

// The entire @react-google-maps/api dependency lives in this module so the
// hospitals page bundle stays lean — load via next/dynamic (ssr: false).

export interface MapHospital {
  id: string;
  place_id: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  rating?: number;
  isOpen?: boolean;
}

interface HospitalMapProps {
  apiKey: string;
  userLocation: { lat: number; lng: number } | null;
  defaultCenter: { lat: number; lng: number };
  hospitals: MapHospital[];
  selectedHospital: MapHospital | null;
  onMapLoad: (map: google.maps.Map) => void;
  onMapUnmount: () => void;
  onMarkerClick: (hospital: MapHospital) => void;
  onInfoClose: () => void;
  /** Fired once when the Maps JS API finishes loading. */
  onApiLoaded: () => void;
}

const libraries: 'places'[] = ['places'];

const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

// Modern, clean map style. Google Maps stylers take literal hex only, so the
// values mirror the md-sys tokens (surface-muted / error-container / error).
// Kept in this file because they cannot reference CSS variables.
const CLEAN_MAP_STYLE = [
  {
    featureType: 'poi',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#64748b' }], // --md-sys-color-surface-muted (light)
  },
  {
    featureType: 'poi.medical',
    elementType: 'geometry.fill',
    stylers: [{ color: '#ffecec' }], // --md-sys-color-error-container (light)
  },
  {
    featureType: 'poi.medical',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#b3261e' }], // --md-sys-color-error (light)
  },
];

export default function HospitalMap({
  apiKey,
  userLocation,
  defaultCenter,
  hospitals,
  selectedHospital,
  onMapLoad,
  onMapUnmount,
  onMarkerClick,
  onInfoClose,
  onApiLoaded,
}: HospitalMapProps) {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey,
    libraries,
  });

  // Fire exactly once (parent handlers re-create every render).
  const firedRef = useRef(false);
  const callbackRef = useRef(onApiLoaded);
  // Assigned in an effect (never during render) per react-hooks/refs.
  useEffect(() => {
    callbackRef.current = onApiLoaded;
  });
  useEffect(() => {
    if (isLoaded && !firedRef.current) {
      firedRef.current = true;
      callbackRef.current();
    }
  }, [isLoaded]);

  if (loadError)
    return (
      <div className="p-10 text-center text-red-500">
        Map Error: {loadError.message}
      </div>
    );

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-500 dark:text-slate-400">
            Loading map...
          </span>
        </div>
      </div>
    );
  }

  return (
    <GoogleMap
      mapContainerStyle={mapContainerStyle}
      center={userLocation || defaultCenter}
      zoom={13}
      onLoad={onMapLoad}
      onUnmount={onMapUnmount}
      options={{
        disableDefaultUI: false,
        zoomControl: true,
        zoomControlOptions: { position: 9 }, // Bottom Right
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        styles: CLEAN_MAP_STYLE,
      }}
    >
      {userLocation && (
        <Marker
          position={userLocation}
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: '#0b6b61', // --md-sys-color-primary-ink (text-safe teal)
            fillOpacity: 1,
            strokeColor: 'white',
            strokeWeight: 2,
          }}
          zIndex={100}
        />
      )}

      {hospitals.map((hospital) => (
        <Marker
          key={hospital.id}
          position={hospital.location}
          onClick={() => onMarkerClick(hospital)}
          // Default Google Red Pin is essentially fine for standard medical view,
          // but let's stick to default animation.
          animation={google.maps.Animation.DROP}
        />
      ))}

      {selectedHospital && (
        <InfoWindow
          position={selectedHospital.location}
          onCloseClick={onInfoClose}
        >
          <div className="p-1 min-w-[200px]">
            <h3 className="font-bold text-slate-900 text-sm mb-1">
              {selectedHospital.name}
            </h3>
            <p className="text-xs text-slate-500 mb-2">
              {selectedHospital.address}
            </p>
            <div className="flex gap-1">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${selectedHospital.isOpen ? 'bg-green-600' : 'bg-red-500'}`}
              >
                {selectedHospital.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}
