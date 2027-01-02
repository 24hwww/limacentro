import React, { useState, useEffect } from 'react';
import { Map, MapMarker, MarkerContent, MarkerPopup, MapRoute } from '@/components/ui/map';
import { Business, Coordinates } from '../types';
import { LIMA_CENTER } from '../constants';
import { LocateFixed } from 'lucide-react';
import MapLibreGL from 'maplibre-gl';

interface MapBoardProps {
  center: Coordinates;
  businesses: Business[];
  userLocation?: Coordinates | null;
  routeCoordinates?: [number, number][] | null;
  onMarkerClick: (b: Business) => void;
  onMapBackgroundClick: () => void;
}

const MapBoard: React.FC<MapBoardProps> = ({ center, businesses, userLocation, routeCoordinates, onMarkerClick, onMapBackgroundClick }) => {
  const [map, setMap] = useState<MapLibreGL.Map | null>(null);

  // Fly to center when it changes
  useEffect(() => {
    if (map && center) {
      map.flyTo({
        center: [center.lng, center.lat],
        zoom: 10,
        duration: 1500,
      });
    }
  }, [map, center]);

  // Fly to user location when GPS fix arrives
  useEffect(() => {
    if (map && userLocation) {
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 15,
        duration: 1500,
      });
    }
  }, [map, userLocation]);

  // Fit bounds to the route when it changes
  useEffect(() => {
    if (map && routeCoordinates && routeCoordinates.length >= 2) {
      const bounds = routeCoordinates.reduce(
        (b, [lng, lat]) => b.extend([lng, lat]),
        new MapLibreGL.LngLatBounds(routeCoordinates[0], routeCoordinates[0]),
      );
      map.fitBounds(bounds, { padding: 60, duration: 1200, maxZoom: 16 });
    }
  }, [map, routeCoordinates]);

  // Clic en el fondo del mapa (los marcadores hacen stopPropagation)
  useEffect(() => {
    if (!map) return;
    const handler = () => onMapBackgroundClick();
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [map, onMapBackgroundClick]);

  return (
    <Map
      ref={setMap}
      center={[LIMA_CENTER.lng, LIMA_CENTER.lat]}
      zoom={8}
      theme="dark"
      className="h-full w-full"
    >
      {routeCoordinates && routeCoordinates.length >= 2 && (
        <MapRoute
          id="directions"
          coordinates={routeCoordinates}
          color="#2563eb"
          width={4}
          opacity={0.85}
          interactive={false}
        />
      )}
      {userLocation && (
        <MapMarker longitude={userLocation.lng} latitude={userLocation.lat}>
          <MarkerContent>
            <div className="relative flex h-8 w-8 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-60" />
              <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg ring-2 ring-white">
                <LocateFixed className="h-4 w-4" />
              </div>
            </div>
          </MarkerContent>
        </MapMarker>
      )}
      {businesses.map((business) => (
        <MapMarker
          key={business.id}
          longitude={business.lng}
          latitude={business.lat}
          onClick={(e) => {
            e.stopPropagation();
            onMarkerClick(business);
          }}
        >
          <MarkerContent>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-2 ring-background transition-transform hover:scale-110">
              <MarkerIcon category={business.category} />
            </div>
          </MarkerContent>
          <MarkerPopup closeButton className="min-w-[200px]">
            <div className="space-y-1">
              <h3 className="font-semibold text-sm">{business.name}</h3>
              <p className="text-xs text-muted-foreground">{business.category}</p>
              <p className="text-xs text-muted-foreground">{business.district}</p>
              {business.rating > 0 && (
                <div className="flex items-center gap-1">
                  <span className="text-yellow-500">★</span>
                  <span className="text-xs">{business.rating.toFixed(1)}</span>
                </div>
              )}
            </div>
          </MarkerPopup>
        </MapMarker>
      ))}
    </Map>
  );
};

// Icon component based on category
const MarkerIcon = ({ category }: { category: string }) => {
  const iconMap: Record<string, string> = {
    'Restaurante': '🍽️',
    'Hotel': '🏨',
    'Tienda': '🛒',
    'Servicios': '🔧',
    'Salud': '🏥',
    'Educación': '📚',
    'Tecnología': '💻',
    'Turismo': '🗺️',
    'Otros': '📍',
  };

  return <span className="text-sm">{iconMap[category] || '📍'}</span>;
};

export default MapBoard;
