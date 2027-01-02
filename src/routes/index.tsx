import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import type { Business, ViewState, Coordinates } from '@/types';
import { LIMA_CENTER, LIMA_DISTRICTS, CATEGORIES } from '@/constants';
import { getBusinesses, createBusiness } from '@/services/api';
import { BusinessCard } from '@/components/BusinessCard';
import { BusinessForm } from '@/components/BusinessForm';
import { BusinessDetailView } from '@/components/BusinessDetailView';
import { Footer } from '@/components/Footer';
import { Search, Map as MapIcon, Plus, LogOut, Menu, LocateFixed, Navigation, X, Loader2 } from 'lucide-react';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import { OnlineUsersCounter } from '@/components/OnlineUsersCounter';
import { LimaStatus } from '@/components/LimaStatus';
import { useAuth } from '@/contexts/AuthContext';
import {
  getCurrentPosition,
  isWithinLima,
  fetchDrivingRoute,
  formatDistance,
  formatDuration,
  type RouteResult,
} from '@/lib/geo';

// El mapa solo se carga en el cliente (MapLibre necesita DOM/WebGL)
const MapBoard = lazy(() => import('@/components/MapBoard'));

interface SearchParams {
  view?: ViewState;
  q?: string;
  district?: string;
  category?: string;
  business?: string;
}

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    view:
      search.view === 'ADD_BUSINESS' || search.view === 'DETAILS'
        ? search.view
        : undefined,
    q: typeof search.q === 'string' ? search.q : undefined,
    district:
      typeof search.district === 'string' ? search.district : undefined,
    category:
      typeof search.category === 'string' ? search.category : undefined,
    business:
      typeof search.business === 'string' ? search.business : undefined,
  }),
  component: HomePage,
});

function HomePage() {
  const navigate = useNavigate({ from: '/' });
  const search = Route.useSearch();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoadingBusinesses, setIsLoadingBusinesses] = useState(true);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [mapCenter, setMapCenter] = useState<Coordinates>(LIMA_CENTER);
  const [mounted, setMounted] = useState(false);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][] | null>(null);
  const [routeInfo, setRouteInfo] = useState<RouteResult | null>(null);
  const [routeTargetName, setRouteTargetName] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [showDestinationPicker, setShowDestinationPicker] = useState(false);
  const [visiblePerCategory, setVisiblePerCategory] = useState(2);
  const noticeTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setMounted(true), []);

  // URL-based state
  const viewState: ViewState = search.view || 'LIST';
  const searchQuery = search.q || '';
  const selectedDistrict = search.district || '';
  const selectedCategory = search.category || '';
  const activeBusinessId = search.business || null;

  const updateURL = (
    newParams: Record<string, string | null | undefined>,
    replace = false,
  ) => {
    navigate({
      to: '.',
      replace,
      search: (prev: Record<string, unknown>) => {
        const next = { ...prev };
        Object.keys(newParams).forEach((key) => {
          const value = newParams[key];
          if (value === null || value === undefined || value === '') {
            delete next[key];
          } else {
            next[key] = value;
          }
        });
        if (next.view === 'LIST') delete next.view;
        return next;
      },
    });
  };

  // Load businesses once
  useEffect(() => {
    const loadBusinesses = async () => {
      try {
        const data = await getBusinesses();
        setBusinesses(data);
      } catch (error) {
        console.error('Failed to load businesses from API:', error);
      } finally {
        setIsLoadingBusinesses(false);
      }
    };
    void loadBusinesses();
  }, []);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return businesses.filter((b) => {
      const matchesSearch =
        b.name.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q);
      const matchesDistrict = selectedDistrict
        ? b.district === selectedDistrict
        : true;
      const matchesCategory = selectedCategory
        ? b.category === selectedCategory
        : true;
      return matchesSearch && matchesDistrict && matchesCategory;
    });
  }, [businesses, searchQuery, selectedDistrict, selectedCategory]);

  const selectedBusiness = useMemo(
    () => businesses.find((b) => String(b.id) === activeBusinessId),
    [businesses, activeBusinessId],
  );

  useEffect(() => {
    setVisiblePerCategory(2);
  }, [searchQuery, selectedDistrict, selectedCategory]);

  const groupedBusinesses = useMemo(() => {
    const groups = new Map<string, Business[]>();
    for (const b of filteredBusinesses) {
      const arr = groups.get(b.category);
      if (arr) arr.push(b);
      else groups.set(b.category, [b]);
    }
    const order = (cat: string) => {
      const i = CATEGORIES.indexOf(cat);
      return i === -1 ? CATEGORIES.length : i;
    };
    return [...groups.entries()]
      .map(([category, items]) => ({ category, items }))
      .sort(
        (a, b) =>
          order(a.category) - order(b.category) ||
          a.category.localeCompare(b.category),
      );
  }, [filteredBusinesses]);

  const hasMoreResults = groupedBusinesses.some(
    (g) => g.items.length > visiblePerCategory,
  );

  // Handlers
  const handleBusinessClick = (b: Business) => {
    setMapCenter({ lat: b.lat, lng: b.lng });
    updateURL({
      business: String(b.id),
      view: 'DETAILS',
      q: searchQuery || null,
      district: selectedDistrict || null,
      category: selectedCategory || null,
    });
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setShowSidebarMobile(false);
    }
  };

  const handleMapBackgroundClick = () => {
    updateURL({
      business: null,
      view: viewState === 'DETAILS' ? 'LIST' : undefined,
      q: searchQuery || null,
      district: selectedDistrict || null,
      category: selectedCategory || null,
    });
  };

  const handleSaveBusiness = async (newBusiness: Business) => {
    try {
      const payload = {
        name: newBusiness.name,
        category: newBusiness.category,
        district: newBusiness.district,
        address: newBusiness.address,
        description: newBusiness.description,
        phone: newBusiness.phone,
        website: newBusiness.website,
        rating: newBusiness.rating,
        lat: newBusiness.lat,
        lng: newBusiness.lng,
        imageUrl: newBusiness.imageUrl,
      };

      const createdBusiness = await createBusiness(payload);
      setBusinesses((prev) => [createdBusiness, ...prev]);
      setMapCenter({
        lat: Number(createdBusiness.lat),
        lng: Number(createdBusiness.lng),
      });
      updateURL({
        business: String(createdBusiness.id),
        view: 'DETAILS',
        q: searchQuery || null,
        district: selectedDistrict || null,
        category: selectedCategory || null,
      });
    } catch (error) {
      console.error('Failed to create business:', error);
      alert(
        'No se pudo guardar el negocio. Verifica que hayas iniciado sesión con Google.',
      );
    }
  };

  const handleSearchChange = (value: string) => {
    // replace: true evita llenar el historial con cada tecla
    updateURL(
      {
        q: value || null,
        district: selectedDistrict || null,
        category: selectedCategory || null,
        business: null,
        view: 'LIST',
      },
      true,
    );
  };

  const handleDistrictChange = (value: string) => {
    updateURL({
      district: value || null,
      q: searchQuery || null,
      category: selectedCategory || null,
      business: null,
      view: 'LIST',
    });
  };

  const handleCategoryChange = (value: string) => {
    updateURL({
      category: value || null,
      q: searchQuery || null,
      district: selectedDistrict || null,
      business: null,
      view: 'LIST',
    });
  };

  const handleAddBusiness = () => {
    updateURL({
      view: 'ADD_BUSINESS',
      business: null,
      q: searchQuery || null,
      district: selectedDistrict || null,
      category: selectedCategory || null,
    });
  };

  const handleCancelAddBusiness = () => {
    updateURL({
      view: 'LIST',
      business: null,
      q: searchQuery || null,
      district: selectedDistrict || null,
      category: selectedCategory || null,
    });
  };

  const showNotice = (message: string) => {
    setGeoNotice(message);
    if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    noticeTimeoutRef.current = setTimeout(() => setGeoNotice(null), 4500);
  };

  const locateUser = async (): Promise<Coordinates | null> => {
    setIsLocating(true);
    try {
      const pos = await getCurrentPosition();
      if (!isWithinLima(pos.lat, pos.lng)) {
        showNotice(
          'Tu ubicación está fuera del rango de LimaCentro. Solo cubrimos la provincia de Lima.',
        );
        return null;
      }
      setUserLocation(pos);
      return pos;
    } catch {
      showNotice(
        'No se pudo obtener tu ubicación. Verifica los permisos de ubicación del navegador.',
      );
      return null;
    } finally {
      setIsLocating(false);
    }
  };

  const handleLocateMe = async () => {
    const pos = await locateUser();
    if (pos) setShowDestinationPicker(true);
  };

  const routeToBusiness = async (business: Business, origin: Coordinates) => {
    setIsRouting(true);
    try {
      const dest = { lat: Number(business.lat), lng: Number(business.lng) };
      const route = await fetchDrivingRoute(origin, dest);
      setRouteCoordinates(route.coordinates);
      setRouteInfo(route);
      setRouteTargetName(business.name);
    } finally {
      setIsRouting(false);
    }
  };

  const handleSelectDestination = async (business: Business) => {
    setShowDestinationPicker(false);
    handleBusinessClick(business);
    const origin = userLocation ?? (await locateUser());
    if (!origin) return;
    await routeToBusiness(business, origin);
  };

  const handleGetDirections = async () => {
    if (!selectedBusiness) return;
    const origin = userLocation ?? (await locateUser());
    if (!origin) return;
    await routeToBusiness(selectedBusiness, origin);
  };

  const handleClearRoute = () => {
    setRouteCoordinates(null);
    setRouteInfo(null);
    setRouteTargetName(null);
  };

  const toggleSidebar = () => setShowSidebarMobile(!showSidebarMobile);

  return (
    <div className="flex flex-col md:flex-row h-screen w-full overflow-hidden bg-gray-100 font-sans text-gray-900">

      {/* MAP AREA */}
      <div className="relative w-full h-full md:w-[65%] lg:w-[70%] z-0 bg-[#262626]">
        {mounted ? (
          <Suspense
            fallback={
              <div className="w-full h-full bg-[#262626] flex items-center justify-center text-gray-500">
                Cargando mapa de Lima...
              </div>
            }
          >
            <MapBoard
              center={mapCenter}
              businesses={filteredBusinesses}
              userLocation={userLocation}
              routeCoordinates={routeCoordinates}
              onMarkerClick={handleBusinessClick}
              onMapBackgroundClick={handleMapBackgroundClick}
            />
          </Suspense>
        ) : (
          <div className="w-full h-full bg-[#262626] flex items-center justify-center text-gray-500">
            Cargando mapa de Lima...
          </div>
        )}
        <button
          onClick={handleLocateMe}
          disabled={isLocating}
          className="absolute top-4 left-4 z-[60] bg-white text-gray-800 p-3 rounded-full shadow-lg border border-gray-300 focus:ring-4 focus:ring-blue-500 transition-all hover:scale-105 disabled:opacity-60"
          aria-label="¿Dónde estoy?"
          title="¿Dónde estoy?"
        >
          {isLocating ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <LocateFixed className="w-5 h-5" />
          )}
        </button>
        <button
          onClick={toggleSidebar}
          className="md:hidden fixed top-4 right-4 z-[60] bg-white text-gray-800 p-3 rounded-full shadow-lg border border-gray-300 focus:ring-4 focus:ring-blue-500 transition-all hover:scale-105"
          aria-label={showSidebarMobile ? 'Ocultar lista' : 'Mostrar lista'}
        >
          {showSidebarMobile ? (
            <MapIcon className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>
        {routeInfo && routeTargetName && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[55] flex items-center gap-2 bg-gray-900 text-white pl-4 pr-2 py-2 rounded-full shadow-xl text-sm max-w-[90%]">
            <Navigation className="w-4 h-4 text-blue-400 flex-shrink-0" />
            <span className="whitespace-nowrap overflow-hidden text-ellipsis">
              A {routeTargetName} · {formatDistance(routeInfo.distanceMeters)} ·{' '}
              {formatDuration(routeInfo.durationSeconds)}
              {isRouting && ' · Calculando…'}
            </span>
            <button
              onClick={handleClearRoute}
              className="p-1 rounded-full hover:bg-white/20 transition-colors flex-shrink-0"
              aria-label="Quitar ruta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {geoNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[3000] bg-gray-900 text-white px-5 py-3 rounded-xl shadow-2xl text-sm max-w-md text-center">
          {geoNotice}
        </div>
      )}

      {/* MOBILE SIDEBAR BACKDROP */}
      {showSidebarMobile && (
        <div
          className="md:hidden fixed inset-0 bg-black bg-opacity-50 z-30 transition-opacity"
          onClick={() => setShowSidebarMobile(false)}
        />
      )}

      {/* SIDEBAR AREA */}
      <div
        className={`
          fixed inset-y-0 left-0 z-40 w-full max-w-sm bg-white flex flex-col shadow-2xl transition-all duration-300 ease-in-out transform
          md:relative md:inset-auto md:max-w-none md:w-[400px] lg:w-[450px] xl:w-[500px]
          ${showSidebarMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
          md:border-r md:border-gray-200
        `}
      >
        {/* HEADER */}
        <div className="p-4 sm:p-5 bg-white border-b border-gray-200 flex-shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-xl sm:text-2xl tracking-tight">LIMACENTRO</h1>
            <OnlineUsersCounter />
          </div>
          <LimaStatus />
          <div className="mt-3 sm:mt-4">
            <UserSection />
          </div>
        </div>

        {/* CONTENT SWITCHER */}
        <div className="flex-1 overflow-hidden relative">
          {viewState === 'ADD_BUSINESS' ? (
            <BusinessForm
              onCancel={handleCancelAddBusiness}
              onSave={handleSaveBusiness}
            />
          ) : (
            <div className="h-full flex flex-col">

              {/* SEARCH & FILTER BAR */}
              <div className="p-3 sm:p-5 space-y-3 sm:space-y-4 bg-white border-b border-gray-200 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative flex-grow">
                    <label htmlFor="search-input" className="sr-only">
                      Buscar negocios
                    </label>
                    <Search className="absolute left-3 sm:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-gray-500" />
                    <input
                      id="search-input"
                      type="text"
                      placeholder="Buscar restaurantes, servicios..."
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      className="w-full pl-9 sm:pl-11 pr-3 sm:pr-4 py-2.5 sm:py-3 bg-gray-50 border border-gray-300 rounded-lg sm:rounded-xl text-sm sm:text-base text-gray-900 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-shadow"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilterSidebar(true)}
                    className="p-2 sm:p-3 bg-gray-100 border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-200 transition-colors"
                    aria-label="Abrir filtros"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 sm:w-5 sm:h-5 text-gray-700"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" /></svg>
                  </button>
                </div>
              </div>

              {/* ACTION BAR */}
              <AuthActionBar onAddBusiness={handleAddBusiness} />

              {/* LIST */}
              <div className="flex-1 overflow-y-auto custom-scrollbar bg-white flex flex-col">
                {isLoadingBusinesses ? (
                  <BusinessListSkeleton />
                ) : filteredBusinesses.length === 0 ? (
                  <div className="p-6 sm:p-10 text-center text-gray-600 flex-1">
                    <p className="text-base sm:text-lg">
                      No se encontraron negocios.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1">
                    <div className="px-3 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-gray-600 uppercase tracking-wider bg-gray-50 sticky top-0 border-b border-gray-200 z-10">
                      {filteredBusinesses.length} Resultados en Lima
                    </div>
                    <div className="flex-1">
                      {groupedBusinesses.map((group) => (
                        <div key={group.category}>
                          <div className="px-3 sm:px-5 py-2 text-[11px] font-bold text-blue-800 uppercase tracking-wider bg-blue-50 border-b border-blue-100">
                            {group.category} · {group.items.length}
                          </div>
                          {group.items.slice(0, visiblePerCategory).map((b) => (
                            <BusinessCard
                              key={b.id}
                              business={b}
                              onClick={handleBusinessClick}
                              isActive={String(activeBusinessId) === String(b.id)}
                            />
                          ))}
                        </div>
                      ))}
                      {hasMoreResults ? (
                        <button
                          onClick={() => setVisiblePerCategory((v) => v + 8)}
                          className="w-full py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 transition-colors border-b border-gray-200"
                        >
                          Mostrar más resultados
                        </button>
                      ) : (
                        <p className="py-3 text-center text-xs text-gray-400">
                          Fin de resultados
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {/* FOOTER */}
                <Footer />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* FILTER SIDEBAR OVERLAY */}
      {showFilterSidebar && (
        <div className="fixed inset-0 z-50 flex pointer-events-none">
          <div
            className="fixed inset-0 bg-black bg-opacity-50 md:hidden pointer-events-auto"
            onClick={() => setShowFilterSidebar(false)}
          ></div>
          <div className="pointer-events-auto relative bg-white w-72 sm:w-80 h-full shadow-xl flex flex-col transform transition-transform duration-300 ease-in-out">
            <div className="p-4 sm:p-5 border-b flex justify-between items-center">
              <h2 className="text-lg sm:text-xl font-bold">Filtros</h2>
              <button
                onClick={() => setShowFilterSidebar(false)}
                className="p-2 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-gray-100 transition-colors"
                aria-label="Cerrar filtros"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 sm:w-6 sm:h-6"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">
                  Distrito
                </label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full text-base font-medium border border-gray-300 rounded-lg px-3 py-2.5 bg-white text-gray-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Todos los distritos</option>
                  {LIMA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">
                  Categoría
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full text-base font-medium border border-gray-300 rounded-lg px-3 py-2.5 bg-white text-gray-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Todas las categorías</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DESTINATION PICKER */}
      {showDestinationPicker && (
        <div className="fixed inset-0 z-[1900] flex items-end md:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowDestinationPicker(false)}
          />
          <div className="relative bg-white w-full md:w-[480px] md:max-w-[90vw] max-h-[70vh] rounded-t-2xl md:rounded-2xl shadow-2xl flex flex-col">
            <div className="p-4 border-b flex justify-between items-center flex-shrink-0">
              <div>
                <h2 className="text-lg font-bold">¿A dónde deseas ir?</h2>
                <p className="text-xs text-gray-500">
                  Trazaremos una ruta desde tu ubicación
                </p>
              </div>
              <button
                onClick={() => setShowDestinationPicker(false)}
                className="p-2 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-gray-100 transition-colors"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto custom-scrollbar">
              {filteredBusinesses.length === 0 ? (
                <p className="p-6 text-center text-gray-500 text-sm">
                  No hay negocios con los filtros actuales.
                </p>
              ) : (
                filteredBusinesses.slice(0, 50).map((b) => (
                  <button
                    key={b.id}
                    onClick={() => void handleSelectDestination(b)}
                    className="w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-blue-50 transition-colors flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
                      <Navigation className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate text-sm">
                        {b.name}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {b.category} · {b.district}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* DETAIL OVERLAY */}
      {selectedBusiness && (
        <BusinessDetailView
          business={selectedBusiness}
          onClose={() =>
            updateURL({
              business: null,
              view: 'LIST',
              q: searchQuery || null,
              district: selectedDistrict || null,
              category: selectedCategory || null,
            })
          }
          onGetDirections={() => void handleGetDirections()}
          isRouting={isRouting}
          routeSummary={
            routeInfo && routeTargetName === selectedBusiness.name
              ? `${formatDistance(routeInfo.distanceMeters)} · ${formatDuration(routeInfo.durationSeconds)}`
              : null
          }
        />
      )}
    </div>
  );
}

function BusinessListSkeleton() {
  return (
    <div className="flex-1" aria-busy="true" aria-label="Cargando negocios">
      <div className="px-3 sm:px-5 py-2.5 sm:py-3">
        <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
      </div>
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex gap-3 sm:gap-4 p-3 sm:p-5 border-b border-gray-200"
        >
          <div className="w-16 h-16 sm:w-24 sm:h-24 flex-shrink-0 bg-gray-200 rounded-md animate-pulse" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="h-3 w-20 bg-gray-200 rounded animate-pulse" />
            <div className="h-4 w-3/4 bg-gray-200 rounded animate-pulse" />
            <div className="h-3 w-1/2 bg-gray-200 rounded animate-pulse" />
            <div className="h-3 w-full bg-gray-200 rounded animate-pulse" />
            <div className="h-3 w-5/6 bg-gray-200 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function UserSection() {
  const { user, isLoading, logout } = useAuth();

  if (isLoading) {
    return <div className="h-10" />;
  }

  if (!user) {
    return <GoogleSignInButton />;
  }

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {user.avatarUrl && (
          <img
            src={user.avatarUrl}
            alt={user.name || 'Usuario'}
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-gray-300 flex-shrink-0"
          />
        )}
        <span className="text-sm font-medium text-gray-900 truncate">
          {user.name}
        </span>
      </div>
      <button
        onClick={() => void logout()}
        className="text-gray-500 hover:text-red-700 p-2 rounded-full hover:bg-red-50 transition-colors"
        aria-label="Cerrar sesión"
      >
        <LogOut className="w-5 h-5 sm:w-6 sm:h-6" />
      </button>
    </div>
  );
}

function AuthActionBar({ onAddBusiness }: { onAddBusiness: () => void }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return (
    <div className="px-3 sm:px-5 py-2.5 sm:py-3 bg-blue-50 border-b border-blue-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 sm:gap-0 flex-shrink-0">
      <span className="text-xs sm:text-sm font-bold text-blue-900">
        ¿Tienes un negocio?
      </span>
      <button
        onClick={onAddBusiness}
        className="flex items-center justify-center gap-1.5 bg-blue-700 text-white px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold hover:bg-blue-800 transition-colors shadow-sm focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
      >
        <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        Registrar Gratis
      </button>
    </div>
  );
}
