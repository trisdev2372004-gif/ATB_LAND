import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LocateFixed,
  Building2,
  Palmtree,
  Home,
  Hotel,
  Compass,
  MapPin,
  ArrowUpRight,
  SlidersHorizontal,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { formatVND } from '../../lib/utils';

const RAW_API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const API_BASE = RAW_API_BASE.endsWith('/api') ? RAW_API_BASE : `${RAW_API_BASE}/api`;
const DEFAULT_CENTER = { lat: 16.4637, lng: 107.5905 }; // Trung tâm TP Huế

const CATEGORY_META = {
  HOMESTAY: {
    label: 'Homestay',
    color: '#0d9488',
    badgeBg: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20',
  },
  RESORT: {
    label: 'Resort',
    color: '#4f46e5',
    badgeBg: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  },
  HOTEL: {
    label: 'Khách sạn',
    color: '#0284c7',
    badgeBg: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  RENTAL_ROOM: {
    label: 'Phòng trọ',
    color: '#d97706',
    badgeBg: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
};

function createPricePinIcon(place, isSelected = false) {
  const meta = CATEGORY_META[place.category] || CATEGORY_META.HOMESTAY;
  const price = Number(place.price || 0);
  const shortPrice =
    price >= 1000000
      ? `${(price / 1000000).toFixed(1).replace('.0', '')}tr`
      : `${Math.round(price / 1000)}k`;

  return L.divIcon({
    className: 'custom-price-pin',
    html: `
      <div style="
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: ${isSelected ? '#0f172a' : '#ffffff'};
        color: ${isSelected ? '#ffffff' : '#0f172a'};
        padding: 4px 9px;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: -0.01em;
        white-space: nowrap;
        box-shadow: ${
          isSelected
            ? '0 10px 25px -5px rgba(15, 23, 42, 0.45), 0 0 0 3px rgba(13, 148, 136, 0.35)'
            : '0 4px 12px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.08)'
        };
        transform: ${isSelected ? 'scale(1.12) translateY(-2px)' : 'scale(1)'};
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      ">
        <span style="
          width: 6px;
          height: 6px;
          border-radius: 9999px;
          background: ${meta.color};
          margin-right: 5px;
          flex-shrink: 0;
        "></span>
        ${shortPrice}
      </div>
    `,
    iconSize: [64, 28],
    iconAnchor: [32, 14],
  });
}

const userLocationIcon = L.divIcon({
  className: 'user-gps-pin',
  html: `
    <div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;inset:-8px;border-radius:9999px;background:rgba(13,148,136,0.22);animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></span>
      <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#0d9488;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></span>
    </div>
  `,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function MapController({ viewTarget }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (!viewTarget) return;
    const targetZoom = viewTarget.zoom || map.getZoom();
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
    const offsetY = isMobileViewport ? 75 : 115;

    const targetPoint = map.project([viewTarget.lat, viewTarget.lng], targetZoom).subtract([0, offsetY]);
    const shiftedLatLng = map.unproject(targetPoint, targetZoom);

    map.flyTo(shiftedLatLng, targetZoom, {
      animate: true,
      duration: 0.6,
    });
  }, [viewTarget, map]);

  return null;
}

export default function NearbyMapSection() {
  const [userLocation, setUserLocation] = useState(DEFAULT_CENTER);
  const [mapView, setMapView] = useState({ ...DEFAULT_CENTER, zoom: 13, ts: 0 });
  const [selectedPlaceKey, setSelectedPlaceKey] = useState(null);

  const [radiusKm, setRadiusKm] = useState(20);
  const [selectedType, setSelectedType] = useState('ALL');
  const [summary, setSummary] = useState({
    totalAll: 0,
    HOMESTAY: 0,
    RESORT: 0,
    HOTEL: 0,
    RENTAL_ROOM: 0,
  });
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [gpsStatus, setGpsStatus] = useState('Đang dùng vị trí mặc định (TP. Huế)');
  const [retryTick, setRetryTick] = useState(0);

  const markerRefs = useRef({});
  const cardRefs = useRef({});

  const detectMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ GPS • Đang xem TP. Huế');
      return;
    }
    setGpsStatus('Đang xác định vị trí của bạn...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setMapView({ ...coords, zoom: 13, ts: Date.now() });
        setSelectedPlaceKey(null);
        setGpsStatus('Đã cập nhật theo vị trí GPS của bạn');
      },
      () => {
        setUserLocation(DEFAULT_CENTER);
        setMapView({ ...DEFAULT_CENTER, zoom: 13, ts: Date.now() });
        setGpsStatus('Chưa cấp quyền GPS • Đang xem quanh trung tâm Huế');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    detectMyLocation();
  }, [detectMyLocation]);

  useEffect(() => {
    let cancelled = false;
    async function fetchNearby() {
      setLoading(true);
      setErrorMsg('');
      try {
        const url = `${API_BASE}/map/nearby?lat=${userLocation.lat}&lng=${userLocation.lng}&radiusKm=${radiusKm}&type=${selectedType}`;
        const res = await fetch(url);
        const json = await res.json().catch(() => ({}));

        if (!res.ok || !json.success) {
          if (!cancelled) {
            setPlaces([]);
            setErrorMsg(json.message || `API trả về lỗi (${res.status}).`);
          }
          return;
        }

        const list = Array.isArray(json.data) ? json.data : [];
        if (!cancelled) {
          setSummary(
            json.summary || {
              totalAll: list.length,
              HOMESTAY: 0,
              RESORT: 0,
              HOTEL: 0,
              RENTAL_ROOM: 0,
            }
          );
          setPlaces(list);
        }
      } catch {
        if (!cancelled) {
          setPlaces([]);
          setErrorMsg('Không kết nối được tới máy chủ bản đồ.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchNearby();
    return () => {
      cancelled = true;
    };
  }, [userLocation.lat, userLocation.lng, radiusKm, selectedType, retryTick]);

  const handleSelectPlace = (place, { scrollCard = false } = {}) => {
    if (!place.lat || !place.lng) return;
    const key = `${place.entityType}-${place._id}`;
    setSelectedPlaceKey(key);
    setMapView({ lat: place.lat, lng: place.lng, zoom: 15, ts: Date.now() });

    const marker = markerRefs.current[key];
    if (marker) {
      marker.openPopup();
    }
    if (scrollCard) {
      cardRefs.current[key]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  };

  const filterPills = [
    { key: 'ALL', label: 'Tất cả', count: summary.totalAll, icon: Compass },
    { key: 'HOMESTAY', label: 'Homestay', count: summary.HOMESTAY, icon: Building2 },
    { key: 'RESORT', label: 'Resort', count: summary.RESORT, icon: Palmtree },
    { key: 'HOTEL', label: 'Khách sạn', count: summary.HOTEL, icon: Hotel },
    { key: 'RENTAL_ROOM', label: 'Phòng trọ', count: summary.RENTAL_ROOM, icon: Home },
  ];

  const getPlaceImage = (place) =>
    place.coverImage || place.image || place.thumbnail || place.media?.[0]?.url || null;

  return (
    <section className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <style>{`
        .atb-modern-popup .leaflet-popup-content-wrapper {
          padding: 0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.18), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .atb-modern-popup .leaflet-popup-content {
          margin: 0;
          width: min(252px, calc(100vw - 64px)) !important;
        }
        .atb-modern-popup .leaflet-popup-tip {
          background: #ffffff;
        }
        .atb-modern-popup a.leaflet-popup-close-button {
          top: 8px;
          right: 8px;
          width: 26px;
          height: 26px;
          border-radius: 9999px;
          background: rgba(15, 23, 42, 0.65);
          color: #ffffff;
          font-size: 16px;
          line-height: 24px;
          text-align: center;
          backdrop-filter: blur(4px);
        }
      `}</style>

      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_12px_40px_-15px_rgba(15,23,42,0.08)] sm:rounded-[28px]">
        <div className="border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white px-4 py-4 sm:px-7 sm:py-5">
          <div className="flex flex-col justify-between gap-3.5 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-teal-700">
                <Sparkles size={13} />
                Khám phá trực quan
              </div>
              <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl lg:text-[26px]">
                Chỗ ở quanh bạn
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-teal-500" />
                <span className="truncate">{gpsStatus}</span>
                <span className="text-slate-300">•</span>
                <span>
                  <strong className="font-bold text-slate-900">{summary.totalAll}</strong> lựa chọn /{' '}
                  <strong className="font-bold text-teal-700">{radiusKm} km</strong>
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex flex-1 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-2xs sm:flex-initial sm:px-3.5">
                <SlidersHorizontal size={15} className="shrink-0 text-slate-400" />
                <select
                  aria-label="Bán kính tìm kiếm"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full bg-transparent text-xs font-bold text-slate-800 outline-none sm:text-sm"
                >
                  <option value={2}>2 km</option>
                  <option value={5}>5 km</option>
                  <option value={10}>10 km</option>
                  <option value={20}>20 km</option>
                  <option value={50}>50 km</option>
                </select>
              </div>

              <button
                type="button"
                onClick={detectMyLocation}
                className="inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.98] sm:gap-2 sm:px-4 sm:text-sm"
              >
                <LocateFixed size={15} />
                <span>Vị trí của tôi</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filterPills.map((item) => {
              const IconComp = item.icon;
              const active = selectedType === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSelectedType(item.key);
                    setSelectedPlaceKey(null);
                  }}
                  className={`group inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                    active
                      ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <IconComp
                    size={14}
                    className={active ? 'text-teal-200' : 'text-slate-400 group-hover:text-teal-600'}
                  />
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold sm:px-2 sm:text-[11px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/70'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative h-[300px] sm:h-[390px] lg:col-span-8 lg:h-[560px]">
            <MapContainer
              center={[userLocation.lat, userLocation.lng]}
              zoom={13}
              className="z-10 h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController viewTarget={mapView} />

              <Marker position={[userLocation.lat, userLocation.lng]} icon={userLocationIcon}>
                <Popup className="atb-modern-popup">
                  <div className="px-4 py-3 text-xs font-bold text-slate-900">
                    Vị trí hiện tại của bạn
                  </div>
                </Popup>
              </Marker>

              <Circle
                center={[userLocation.lat, userLocation.lng]}
                radius={radiusKm * 1000}
                pathOptions={{
                  color: '#0d9488',
                  weight: 1.5,
                  dashArray: '6 6',
                  fillColor: '#0d9488',
                  fillOpacity: 0.06,
                }}
              />

              {places.map((place) => {
                if (!place.lat || !place.lng) return null;
                const key = `${place.entityType}-${place._id}`;
                const isSelected = selectedPlaceKey === key;
                const imgUrl = getPlaceImage(place);

                return (
                  <Marker
                    key={key}
                    position={[place.lat, place.lng]}
                    icon={createPricePinIcon(place, isSelected)}
                    zIndexOffset={isSelected ? 1000 : 0}
                    ref={(el) => {
                      if (el) markerRefs.current[key] = el;
                      else delete markerRefs.current[key];
                    }}
                    eventHandlers={{
                      click: () => handleSelectPlace(place, { scrollCard: true }),
                    }}
                  >
                    <Popup
                      className="atb-modern-popup"
                      autoPanPaddingTopLeft={[24, 90]}
                      autoPanPaddingBottomRight={[24, 24]}
                    >
                      <div className="bg-white">
                        <div className="relative h-28 w-full bg-slate-100 sm:h-32">
                          {imgUrl ? (
                            <img src={imgUrl} alt={place.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-xs font-extrabold text-white">
                              ATB LAND
                            </div>
                          )}
                          <span
                            className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold backdrop-blur-md ${
                              CATEGORY_META[place.category]?.badgeBg || 'bg-white/90 text-slate-800'
                            }`}
                          >
                            {CATEGORY_META[place.category]?.label || place.category}
                          </span>
                          <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                            {place.distanceKm} km
                          </span>
                        </div>

                        <div className="p-3">
                          <h3 className="line-clamp-2 text-[13px] font-extrabold leading-snug text-slate-900">
                            {place.title}
                          </h3>
                          <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500">
                            <MapPin size={11} className="shrink-0 text-slate-400" />
                            <span className="truncate">{place.address}</span>
                          </p>

                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                            <div>
                              <span className="text-sm font-extrabold text-red-700">
                                {formatVND(place.price)}
                              </span>
                              <span className="text-[10px] text-slate-400">/{place.priceLabel}</span>
                            </div>
                            <Link
                              to={
                                place.entityType === 'RENTAL_ROOM'
                                  ? `/rental-rooms/${place.slug || place._id}`
                                  : `/accommodation/${place.slug || place._id}`
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-2.5 py-1.5 text-[11px] font-bold !text-white hover:bg-teal-800"
                            >
                              Chi tiết
                              <ArrowUpRight size={12} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>

            <button
              type="button"
              onClick={detectMyLocation}
              title="Về vị trí của tôi"
              className="absolute bottom-4 right-3 z-20 flex h-10 w-10 touch-manipulation items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-teal-50 hover:text-teal-700"
            >
              <LocateFixed size={18} />
            </button>
          </div>

          <div className="flex flex-col border-t border-slate-100 bg-slate-50/40 lg:col-span-4 lg:max-h-[560px] lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-2.5 sm:py-3">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Đề xuất ({places.length})
              </span>
              <span className="text-[11px] text-slate-400">Chạm để xem trên bản đồ</span>
            </div>

            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto p-3 lg:flex-1 lg:snap-none lg:flex-col lg:gap-2.5 lg:overflow-y-auto">
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex w-[78vw] max-w-[300px] shrink-0 animate-pulse gap-3 rounded-2xl border border-slate-100 bg-white p-3 lg:w-auto lg:max-w-none"
                  >
                    <div className="h-20 w-20 shrink-0 rounded-xl bg-slate-200" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3 w-1/3 rounded bg-slate-200" />
                      <div className="h-4 w-4/5 rounded bg-slate-200" />
                      <div className="h-3 w-2/3 rounded bg-slate-200" />
                    </div>
                  </div>
                ))
              ) : places.length === 0 ? (
                <div className="flex h-48 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center lg:h-64">
                  <Compass size={28} className="text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-700">
                    {errorMsg || 'Chưa tìm thấy chỗ ở phù hợp'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Thử mở rộng bán kính lên 50 km, quay về trung tâm Huế hoặc tải lại.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedType('ALL');
                        setRadiusKm(50);
                        setUserLocation(DEFAULT_CENTER);
                        setMapView({ ...DEFAULT_CENTER, zoom: 12, ts: Date.now() });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
                    >
                      Mở rộng 50 km (Huế)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRetryTick((t) => t + 1)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw size={12} /> Thử lại
                    </button>
                  </div>
                </div>
              ) : (
                places.map((place) => {
                  const key = `${place.entityType}-${place._id}`;
                  const isSelected = selectedPlaceKey === key;
                  const imgUrl = getPlaceImage(place);

                  return (
                    <div
                      key={key}
                      ref={(el) => {
                        if (el) cardRefs.current[key] = el;
                      }}
                      onClick={() => handleSelectPlace(place)}
                      className={`group flex w-[82vw] max-w-[320px] shrink-0 snap-center cursor-pointer gap-3 rounded-2xl border p-3 transition-all lg:w-auto lg:max-w-none lg:snap-align-none ${
                        isSelected
                          ? 'border-teal-600 bg-white shadow-md shadow-teal-900/5 ring-2 ring-teal-600/15'
                          : 'border-slate-200/70 bg-white hover:border-teal-300 hover:shadow-sm'
                      }`}
                    >
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-24 sm:w-24">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={place.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-[10px] font-extrabold text-white">
                            ATB LAND
                          </div>
                        )}
                        <span className="absolute bottom-1 left-1 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {place.distanceKm} km
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                CATEGORY_META[place.category]?.badgeBg || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {CATEGORY_META[place.category]?.label || place.category}
                            </span>
                            {isSelected && (
                              <span className="text-[10px] font-bold text-teal-700">Đang xem</span>
                            )}
                          </div>

                          <h3 className="mt-1 line-clamp-1 text-xs font-bold text-slate-900 group-hover:text-teal-700 sm:text-sm">
                            {place.title}
                          </h3>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                            {place.address}
                          </p>
                        </div>

                        <div className="mt-2 flex items-baseline justify-between gap-1">
                          <div className="truncate">
                            <span className="text-xs font-extrabold text-red-700 sm:text-sm">
                              {formatVND(place.price)}
                            </span>
                            <span className="text-[10px] text-slate-400">/{place.priceLabel}</span>
                          </div>
                          <Link
                            to={
                              place.entityType === 'RENTAL_ROOM'
                                ? `/rental-rooms/${place.slug || place._id}`
                                : `/accommodation/${place.slug || place._id}`
                            }
                            onClick={(e) => e.stopPropagation()}
                            className="shrink-0 text-[11px] font-semibold text-teal-700 hover:underline"
                          >
                            Xem →
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}