import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import VIETNAM_LOCALES from '../../data/vietnam-locales.json';
import { api } from '../../api';
import AmenityIcon from './AmenityIcon';

export const DEFAULT_AMENITIES = [
  'Điều hòa',
  'Wifi',
  'Bể bơi',
  'Bãi đỗ xe',
  'Ban công',
  'Ăn sáng',
];

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const INITIAL_VISIBLE_AMENITIES = 10;

const TIME_OPTIONS = Array.from({ length: 24 }, (_, h) => {
  const hh = String(h).padStart(2, '0');
  return `${hh}:00`;
});

function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDateRangeLabel(checkIn, checkOut) {
  const d1 = parseIsoDate(checkIn);
  const d2 = parseIsoDate(checkOut);
  if (!d1 && !d2) return 'Thêm ngày';
  if (d1 && !d2) return `${d1.getDate()} thg ${d1.getMonth() + 1}`;
  if (d1 && d2) {
    if (d1.getMonth() === d2.getMonth() && d1.getFullYear() === d2.getFullYear()) {
      return `${d1.getDate()} - ${d2.getDate()} thg ${d1.getMonth() + 1}`;
    }
    return `${d1.getDate()} thg ${d1.getMonth() + 1} - ${d2.getDate()} thg ${d2.getMonth() + 1}`;
  }
  return 'Thêm ngày';
}

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const days = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(year, month, 1 - startOffset + i);
    days.push({
      date: dt,
      iso: toIsoDate(dt),
      isCurrentMonth: dt.getMonth() === month,
    });
  }
  return days;
}

function findProvince(cityValue) {
  if (!cityValue || cityValue === 'ALL') return null;
  const q = String(cityValue).trim().toLowerCase();
  return (
    VIETNAM_LOCALES.find(
      (p) =>
        p.Name?.toLowerCase() === q ||
        p.FullName?.toLowerCase() === q ||
        p.Code === cityValue ||
        p.Name?.toLowerCase().includes(q)
    ) || null
  );
}

function normalizeWardName(item, province) {
  if (!item) return '';
  if (typeof item === 'object') {
    if (item.FullName) return item.FullName;
    const rawName = item.Name || '';
    if (!rawName) return '';
    if (/^(phường|xã|đặc khu|quận|huyện|thị xã)\s+/i.test(rawName)) {
      return rawName;
    }
    const matchedWard = province?.Wards?.find(
      (w) => w.Name?.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedWard?.FullName) return matchedWard.FullName;
    const matchedDistrict = province?.Districts?.find(
      (d) => d.Name?.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedDistrict?.FullName) return matchedDistrict.FullName;
    return rawName;
  }

  const text = String(item).trim();
  if (!text) return '';
  if (/^(phường|xã|đặc khu|quận|huyện|thị xã)\s+/i.test(text)) {
    return text;
  }

  const lower = text.toLowerCase();
  for (const prov of province ? [province, ...VIETNAM_LOCALES] : VIETNAM_LOCALES) {
    const ward = prov.Wards?.find(
      (w) => w.FullName?.toLowerCase() === lower || w.Name?.toLowerCase() === lower
    );
    if (ward?.FullName) return ward.FullName;

    const district = prov.Districts?.find(
      (d) => d.FullName?.toLowerCase() === lower || d.Name?.toLowerCase() === lower
    );
    if (district?.FullName) return district.FullName;
  }
  return text;
}

export default function SearchFilterForm({
  city = 'ALL',
  onCityChange,
  district = 'ALL',
  onDistrictChange,
  availableDistricts,
  checkInDate,
  onCheckInDateChange,
  checkOutDate,
  onCheckOutDateChange,
  checkInTime,
  onCheckInTimeChange,
  checkOutTime,
  onCheckOutTimeChange,
  guests,
  onGuestsChange,
  selectedAmenities = [],
  onToggleAmenity,
  amenitiesList,
  onResetFilters,
  onSearchSubmit,
  showAmenities = true,
  stickyTopOffset = 64,
  enableSticky = true,
}) {
  const sentinelRef = useRef(null);
  const inlineFormRef = useRef(null);
  const stickyFormRef = useRef(null);
  const popoverRef = useRef(null);
  const wasStuckRef = useRef(false);

  const inlineCityRef = useRef(null);
  const inlineWardRef = useRef(null);
  const inlineDateRef = useRef(null);
  const inlineGuestRef = useRef(null);

  const stickyCityRef = useRef(null);
  const stickyWardRef = useRef(null);
  const stickyDateRef = useRef(null);
  const stickyGuestRef = useRef(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [headerState, setHeaderState] = useState({
    hidden: false,
    height: stickyTopOffset,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const [formHeight, setFormHeight] = useState(60);
  const [activeTab, setActiveTab] = useState(null); // 'CITY' | 'WARD' | 'DATE' | 'GUEST' | null
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 360 });

  const [internalCity, setInternalCity] = useState(city || 'ALL');
  const [internalDistrict, setInternalDistrict] = useState(district || 'ALL');
  const [cityQuery, setCityQuery] = useState('');
  const [wardQuery, setWardQuery] = useState('');

  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);
  const todayIso = toIsoDate(today);

  const [internalCheckIn, setInternalCheckIn] = useState('');
  const [internalCheckOut, setInternalCheckOut] = useState('');
  const [internalCheckInTime, setInternalCheckInTime] = useState('14:00');
  const [internalCheckOutTime, setInternalCheckOutTime] = useState('11:00');
  const [internalGuests, setInternalGuests] = useState(2);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const [backendAmenities, setBackendAmenities] = useState([]);
  const [showAllAmenities, setShowAllAmenities] = useState(false);

  const currentCity = onCityChange ? city : internalCity;
  const currentDistrict = onDistrictChange ? district : internalDistrict;
  const currentCheckIn = checkInDate !== undefined ? checkInDate : internalCheckIn;
  const currentCheckOut = checkOutDate !== undefined ? checkOutDate : internalCheckOut;
  const currentCheckInTime = checkInTime !== undefined ? checkInTime : internalCheckInTime;
  const currentCheckOutTime = checkOutTime !== undefined ? checkOutTime : internalCheckOutTime;
  const currentGuests =
    guests !== undefined && guests !== 'ALL' && guests !== ''
      ? Math.max(1, Number(guests))
      : internalGuests;

  const activeStickyTop = headerState.hidden ? 0 : headerState.height;

  // Detect mobile viewport
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = () => setIsMobile(mq.matches);
    handleChange();
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  // Khóa scroll nền khi mở mobile bottom sheet
  useEffect(() => {
    if (!mobileSheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileSheetOpen]);

  const setCityValue = (val) => {
    if (typeof onCityChange === 'function') {
      if (onCityChange.length > 0) onCityChange({ target: { value: val } });
      else onCityChange(val);
    } else {
      setInternalCity(val);
    }
    if (typeof onDistrictChange === 'function') {
      onDistrictChange('ALL');
    } else {
      setInternalDistrict('ALL');
    }
  };

  const setDistrictValue = (val) => {
    if (typeof onDistrictChange === 'function') {
      onDistrictChange(val);
    } else {
      setInternalDistrict(val);
    }
  };

  const setCheckInValue = (val) => {
    if (typeof onCheckInDateChange === 'function') onCheckInDateChange(val);
    else setInternalCheckIn(val);
  };

  const setCheckOutValue = (val) => {
    if (typeof onCheckOutDateChange === 'function') onCheckOutDateChange(val);
    else setInternalCheckOut(val);
  };

  const setCheckInTimeValue = (val) => {
    if (typeof onCheckInTimeChange === 'function') onCheckInTimeChange(val);
    else setInternalCheckInTime(val);
  };

  const setCheckOutTimeValue = (val) => {
    if (typeof onCheckOutTimeChange === 'function') onCheckOutTimeChange(val);
    else setInternalCheckOutTime(val);
  };

  const setGuestsValue = (val) => {
    const safe = Math.max(1, Number(val || 1));
    if (typeof onGuestsChange === 'function') onGuestsChange(String(safe));
    else setInternalGuests(safe);
  };

  useEffect(() => {
    if (!showAmenities || Array.isArray(amenitiesList)) return;
    let cancelled = false;
    api.amenities
      ?.getAll?.()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.data) && res.data.length > 0) {
          setBackendAmenities(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showAmenities, amenitiesList]);

  useEffect(() => {
    const onHeaderVisibility = (e) => {
      const { hidden, height } = e.detail || {};
      setHeaderState({
        hidden: Boolean(hidden),
        height: Number(height) > 0 ? Number(height) : stickyTopOffset,
      });
    };
    const onModalVisibility = (e) => {
      const isOpen = Boolean(e?.detail?.open);
      setModalOpen(isOpen);
      if (isOpen) {
        setActiveTab(null);
        setMobileSheetOpen(false);
      }
    };
    window.addEventListener('atb:header-visibility', onHeaderVisibility);
    window.addEventListener('atb:modal-visibility', onModalVisibility);
    return () => {
      window.removeEventListener('atb:header-visibility', onHeaderVisibility);
      window.removeEventListener('atb:modal-visibility', onModalVisibility);
    };
  }, [stickyTopOffset]);

  const amenityOptions = useMemo(() => {
    if (Array.isArray(amenitiesList) && amenitiesList.length > 0) {
      return amenitiesList.map((item) =>
        typeof item === 'object' ? item : { _id: item, name: item, icon: '' }
      );
    }
    if (backendAmenities.length > 0) {
      return backendAmenities;
    }
    return DEFAULT_AMENITIES.map((name) => ({ _id: name, name, icon: '' }));
  }, [amenitiesList, backendAmenities]);

  const visibleAmenities = useMemo(() => {
    if (showAllAmenities || amenityOptions.length <= INITIAL_VISIBLE_AMENITIES) {
      return amenityOptions;
    }
    return amenityOptions.slice(0, INITIAL_VISIBLE_AMENITIES);
  }, [amenityOptions, showAllAmenities]);

  const hiddenAmenitiesCount = Math.max(0, amenityOptions.length - INITIAL_VISIBLE_AMENITIES);

  useEffect(() => {
    if (!enableSticky || modalOpen) {
      wasStuckRef.current = false;
      setIsStuck(false);
      return;
    }

    const measureAndCheck = () => {
      const formEl = inlineFormRef.current;
      if (formEl) {
        const h = formEl.getBoundingClientRect().height;
        if (h > 0) setFormHeight(h);
      }
      const sentinel = sentinelRef.current;
      if (!sentinel) return;

      const sRect = sentinel.getBoundingClientRect();
      const enterAt = activeStickyTop - 6;
      const exitAt = activeStickyTop + 14;

      let nextStuck = wasStuckRef.current;
      if (!wasStuckRef.current && sRect.top <= enterAt) {
        nextStuck = true;
      } else if (wasStuckRef.current && sRect.top >= exitAt) {
        nextStuck = false;
      }

      if (nextStuck !== wasStuckRef.current) {
        wasStuckRef.current = nextStuck;
        setIsStuck(nextStuck);
      }
    };

    measureAndCheck();
    window.addEventListener('scroll', measureAndCheck, { passive: true });
    window.addEventListener('resize', measureAndCheck);
    return () => {
      window.removeEventListener('scroll', measureAndCheck);
      window.removeEventListener('resize', measureAndCheck);
    };
  }, [enableSticky, modalOpen, activeStickyTop]);

  // Chỉ tính tọa độ popover cho Desktop
  useLayoutEffect(() => {
    if (!activeTab || modalOpen || isMobile) return;

    const refs = isStuck
      ? {
          CITY: stickyCityRef,
          WARD: stickyWardRef,
          DATE: stickyDateRef,
          GUEST: stickyGuestRef,
        }
      : {
          CITY: inlineCityRef,
          WARD: inlineWardRef,
          DATE: inlineDateRef,
          GUEST: inlineGuestRef,
        };

    const formEl = isStuck ? stickyFormRef.current : inlineFormRef.current;

    const updatePosition = () => {
      const anchor = refs[activeTab]?.current?.getBoundingClientRect();
      const formRect = formEl?.getBoundingClientRect();
      if (!anchor) return;

      const vw = window.innerWidth;
      const desiredWidth =
        activeTab === 'DATE'
          ? Math.min(420, vw - 24)
          : activeTab === 'GUEST'
            ? Math.min(300, vw - 24)
            : Math.min(360, Math.max(260, anchor.width), vw - 24);

      let left = anchor.left;
      if (activeTab === 'DATE') {
        left = anchor.left + anchor.width / 2 - desiredWidth / 2;
      } else if (activeTab === 'GUEST') {
        const rightEdge = formRect ? formRect.right : anchor.right;
        left = rightEdge - desiredWidth;
      }

      left = Math.min(Math.max(12, left), vw - desiredWidth - 12);
      const top = (formRect ? formRect.bottom : anchor.bottom) + 10;

      setCoords({ top, left, width: desiredWidth });
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [activeTab, isStuck, modalOpen, activeStickyTop, isMobile]);

  useEffect(() => {
    if (isMobile) return;
    const handleClickOutside = (e) => {
      const inInline = inlineFormRef.current?.contains(e.target);
      const inSticky = stickyFormRef.current?.contains(e.target);
      const inPopover = popoverRef.current?.contains(e.target);
      if (!inInline && !inSticky && !inPopover) {
        setActiveTab(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setActiveTab(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMobile]);

  const selectedProvince = useMemo(() => findProvince(currentCity), [currentCity]);

  const filteredProvinces = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return VIETNAM_LOCALES;
    return VIETNAM_LOCALES.filter(
      (p) =>
        p.Name?.toLowerCase().includes(q) ||
        p.FullName?.toLowerCase().includes(q)
    );
  }, [cityQuery]);

  const wardOptions = useMemo(() => {
    let baseList = [];
    if (Array.isArray(availableDistricts) && availableDistricts.length > 0) {
      baseList = availableDistricts
        .map((item) => normalizeWardName(item, selectedProvince))
        .filter(Boolean);
    } else if (selectedProvince?.Wards?.length) {
      baseList = selectedProvince.Wards.map((w) => w.FullName || w.Name).filter(Boolean);
    } else if (selectedProvince?.Districts?.length) {
      baseList = selectedProvince.Districts.map((d) => d.FullName || d.Name).filter(Boolean);
    }

    const deduped = Array.from(new Set(baseList));
    const q = wardQuery.trim().toLowerCase();
    const filtered = q
      ? deduped.filter((name) => name.toLowerCase().includes(q))
      : deduped;

    const normalizedCurrent =
      currentDistrict && currentDistrict !== 'ALL'
        ? normalizeWardName(currentDistrict, selectedProvince)
        : 'ALL';

    if (
      normalizedCurrent &&
      normalizedCurrent !== 'ALL' &&
      !filtered.includes(normalizedCurrent)
    ) {
      return [normalizedCurrent, ...filtered];
    }
    return filtered;
  }, [availableDistricts, selectedProvince, wardQuery, currentDistrict]);

  const calendarDays = useMemo(
    () => buildCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const handleDayClick = (iso) => {
    if (iso < todayIso) return;
    if (!currentCheckIn || (currentCheckIn && currentCheckOut)) {
      setCheckInValue(iso);
      setCheckOutValue('');
    } else if (iso <= currentCheckIn) {
      setCheckInValue(iso);
      setCheckOutValue('');
    } else {
      setCheckOutValue(iso);
    }
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    setActiveTab(null);
    setMobileSheetOpen(false);
    onSearchSubmit?.(e, {
      city: currentCity,
      district: currentDistrict,
      checkInDate: currentCheckIn,
      checkOutDate: currentCheckOut,
      checkInTime: currentCheckInTime,
      checkOutTime: currentCheckOutTime,
      guests: currentGuests,
      amenities: selectedAmenities,
    });
  };

  const handleReset = () => {
    setCityValue('ALL');
    setDistrictValue('ALL');
    setCityQuery('');
    setWardQuery('');
    setCheckInValue('');
    setCheckOutValue('');
    setGuestsValue(2);
    onResetFilters?.();
  };

  const cityDisplayLabel =
    currentCity && currentCity !== 'ALL' ? currentCity : 'Bất cứ nơi đâu';
  const wardDisplayLabel =
    currentDistrict && currentDistrict !== 'ALL'
      ? currentDistrict
      : 'Bất cứ phường nào';
  const dateDisplayLabel = formatDateRangeLabel(currentCheckIn, currentCheckOut);

  const mobileSubSummary = [
    currentDistrict !== 'ALL' ? currentDistrict : null,
    currentCheckIn ? dateDisplayLabel : 'Thêm ngày',
    `${currentGuests} khách`,
  ]
    .filter(Boolean)
    .join(' · ');

  const openMobileTab = (tab = 'CITY') => {
    setActiveTab(tab);
    setMobileSheetOpen(true);
  };

  // Nội dung dùng chung cho Desktop Popover & Mobile Bottom Sheet
  const renderTabContent = (tab, isSheet = false) => {
    if (tab === 'CITY') {
      return (
        <>
          <div className="flex items-center gap-2">
            <input
              type="text"
              autoFocus={!isSheet}
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Tìm tỉnh / thành phố..."
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
            {cityQuery && (
              <button
                type="button"
                onClick={() => setCityQuery('')}
                aria-label="Xóa tìm kiếm"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <div
            className={`mt-3 space-y-1 overflow-y-auto pr-1 ${
              isSheet ? 'max-h-[45vh]' : 'max-h-64'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setCityValue('ALL');
                setCityQuery('');
                setActiveTab('WARD');
              }}
              className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                currentCity === 'ALL'
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-teal-700">
                <MapPin size={16} />
              </span>
              <span>Bất cứ nơi đâu</span>
            </button>

            {filteredProvinces.length > 0 ? (
              filteredProvinces.map((prov) => {
                const selected =
                  currentCity === prov.Name || currentCity === prov.FullName;
                return (
                  <button
                    key={prov.Code || prov.Name}
                    type="button"
                    onClick={() => {
                      setCityValue(prov.Name);
                      setCityQuery('');
                      setWardQuery('');
                      setActiveTab('WARD');
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                      selected
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-teal-700">
                      <MapPin size={16} />
                    </span>
                    <span className="truncate">{prov.FullName || prov.Name}</span>
                  </button>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                Không tìm thấy thành phố phù hợp
              </div>
            )}
          </div>
        </>
      );
    }

    if (tab === 'WARD') {
      return (
        <>
          <div className="flex items-center gap-2">
            <input
              type="text"
              autoFocus={!isSheet}
              value={wardQuery}
              onChange={(e) => setWardQuery(e.target.value)}
              placeholder={
                currentCity === 'ALL' && wardOptions.length === 0
                  ? 'Chọn thành phố trước...'
                  : 'Tìm phường / xã...'
              }
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
            {wardQuery && (
              <button
                type="button"
                onClick={() => setWardQuery('')}
                aria-label="Xóa tìm kiếm"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <div
            className={`mt-3 space-y-1 overflow-y-auto pr-1 ${
              isSheet ? 'max-h-[45vh]' : 'max-h-64'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setDistrictValue('ALL');
                setWardQuery('');
                setActiveTab('DATE');
              }}
              className={`flex w-full items-center rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                currentDistrict === 'ALL'
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Bất cứ phường nào
            </button>

            {wardOptions.length > 0 ? (
              wardOptions.map((wardName, idx) => {
                const selected = currentDistrict === wardName;
                return (
                  <button
                    key={`${wardName}-${idx}`}
                    type="button"
                    onClick={() => {
                      setDistrictValue(wardName);
                      setWardQuery('');
                      setActiveTab('DATE');
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                      selected
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{wardName}</span>
                  </button>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                {currentCity === 'ALL'
                  ? 'Chọn tỉnh/thành phố trước'
                  : 'Không có phường/xã khớp'}
              </div>
            )}
          </div>
        </>
      );
    }

    if (tab === 'DATE') {
      return (
        <>
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="text-sm font-extrabold text-slate-900">
              tháng {viewMonth + 1} {viewYear}
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-xs font-semibold">
            {WEEKDAYS.map((wd, idx) => (
              <div
                key={wd}
                className={`py-1 ${idx >= 5 ? 'text-rose-500' : 'text-slate-400'}`}
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
            {calendarDays.map((day, idx) => {
              const isPast = day.iso < todayIso;
              const isStart = currentCheckIn === day.iso;
              const isEnd = currentCheckOut === day.iso;
              const isInRange =
                currentCheckIn &&
                currentCheckOut &&
                day.iso > currentCheckIn &&
                day.iso < currentCheckOut;
              const isSelected = isStart || isEnd || isInRange;

              const colIndex = idx % 7;
              const isRowStart = colIndex === 0;
              const isRowEnd = colIndex === 6;

              let shapeClass = 'rounded-full';
              if (isStart && isEnd) {
                shapeClass = 'rounded-full';
              } else if (isStart && currentCheckOut) {
                shapeClass = isRowEnd ? 'rounded-full' : 'rounded-l-full rounded-r-none';
              } else if (isEnd) {
                shapeClass = isRowStart ? 'rounded-full' : 'rounded-r-full rounded-l-none';
              } else if (isInRange) {
                if (isRowStart && isRowEnd) shapeClass = 'rounded-full';
                else if (isRowStart) shapeClass = 'rounded-l-full rounded-r-none';
                else if (isRowEnd) shapeClass = 'rounded-r-full rounded-l-none';
                else shapeClass = 'rounded-none';
              }

              return (
                <button
                  key={day.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => handleDayClick(day.iso)}
                  className={`flex h-10 w-full items-center justify-center text-xs transition ${shapeClass} ${
                    isSelected
                      ? 'bg-[#222222] font-bold text-white'
                      : isPast
                        ? 'cursor-not-allowed text-slate-300 line-through'
                        : !day.isCurrentMonth
                          ? 'text-slate-400 hover:bg-slate-100'
                          : 'font-medium text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {String(day.date.getDate()).padStart(2, '0')}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-800">
                Giờ nhận phòng
              </label>
              <select
                value={currentCheckInTime}
                onChange={(e) => setCheckInTimeValue(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-teal-600"
              >
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-800">
                Giờ trả phòng
              </label>
              <select
                value={currentCheckOutTime}
                onChange={(e) => setCheckOutTimeValue(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-teal-600"
              >
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isSheet && (
            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setCheckInValue('');
                  setCheckOutValue('');
                  setActiveTab('GUEST');
                }}
                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                Lúc nào cũng được
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('GUEST')}
                className="rounded-xl bg-slate-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
              >
                Xong
              </button>
            </div>
          )}
        </>
      );
    }

    if (tab === 'GUEST') {
      return (
        <>
          <div className="flex items-center justify-between gap-4 py-2">
            <div>
              <div className="text-sm font-bold text-slate-900">Người lớn</div>
              <div className="text-xs text-slate-500">Lớn hơn 6 tuổi</div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-2.5 py-1.5">
              <button
                type="button"
                disabled={currentGuests <= 1}
                onClick={() => setGuestsValue(currentGuests - 1)}
                aria-label="Giảm số khách"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
              >
                <Minus size={16} />
              </button>
              <span className="min-w-[24px] text-center text-sm font-bold text-slate-900">
                {currentGuests}
              </span>
              <button
                type="button"
                onClick={() => setGuestsValue(currentGuests + 1)}
                aria-label="Tăng số khách"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          {!isSheet && (
            <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab(null)}
                className="rounded-xl bg-slate-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
              >
                Đóng
              </button>
            </div>
          )}
        </>
      );
    }

    return null;
  };

  // Thanh tìm kiếm gọn cho Mobile + Pill Bar cho Desktop
  const renderPillBar = (isStickyBar) => {
    const formRef = isStickyBar ? stickyFormRef : inlineFormRef;
    const cityRef = isStickyBar ? stickyCityRef : inlineCityRef;
    const wardRef = isStickyBar ? stickyWardRef : inlineWardRef;
    const dateRef = isStickyBar ? stickyDateRef : inlineDateRef;
    const guestRef = isStickyBar ? stickyGuestRef : inlineGuestRef;

    return (
      <form ref={formRef} onSubmit={handleSubmit} className="mx-auto w-full max-w-5xl">
        {/* Mobile compact bar */}
        <div className="flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onClick={() => openMobileTab('CITY')}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-md active:scale-[0.99]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <Search size={16} strokeWidth={2.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-900">
                {cityDisplayLabel}
              </span>
              <span className="block truncate text-xs font-medium text-slate-500">
                {mobileSubSummary}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => openMobileTab('CITY')}
            aria-label="Bộ lọc"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md active:scale-95"
          >
            <SlidersHorizontal size={18} />
          </button>
        </div>

        {/* Desktop pill bar */}
        <div className="hidden w-full items-center rounded-full border border-slate-200 bg-white p-1.5 shadow-md transition hover:shadow-lg sm:flex">
          <button
            ref={cityRef}
            type="button"
            onClick={() => setActiveTab((prev) => (prev === 'CITY' ? null : 'CITY'))}
            className={`flex-1 truncate rounded-full px-4 py-2 text-left text-sm font-semibold transition ${
              activeTab === 'CITY'
                ? 'bg-slate-100 text-slate-900'
                : currentCity && currentCity !== 'ALL'
                  ? 'text-slate-900 hover:bg-slate-50'
                  : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            {cityDisplayLabel}
          </button>

          <span className="h-6 w-px shrink-0 bg-slate-200" />

          <button
            ref={wardRef}
            type="button"
            onClick={() => setActiveTab((prev) => (prev === 'WARD' ? null : 'WARD'))}
            className={`flex-1 truncate rounded-full px-4 py-2 text-left text-sm font-semibold transition ${
              activeTab === 'WARD'
                ? 'bg-slate-100 text-slate-900'
                : currentDistrict && currentDistrict !== 'ALL'
                  ? 'text-slate-900 hover:bg-slate-50'
                  : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            {wardDisplayLabel}
          </button>

          <span className="h-6 w-px shrink-0 bg-slate-200" />

          <button
            ref={dateRef}
            type="button"
            onClick={() => setActiveTab((prev) => (prev === 'DATE' ? null : 'DATE'))}
            className={`flex-1 truncate rounded-full px-4 py-2 text-center text-sm font-semibold transition ${
              activeTab === 'DATE'
                ? 'bg-slate-100 text-slate-900'
                : currentCheckIn
                  ? 'text-slate-900 hover:bg-slate-50'
                  : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            {dateDisplayLabel}
          </button>

          <span className="h-6 w-px shrink-0 bg-slate-200" />

          <div className="flex items-center justify-end gap-1">
            <button
              ref={guestRef}
              type="button"
              onClick={() => setActiveTab((prev) => (prev === 'GUEST' ? null : 'GUEST'))}
              className={`truncate rounded-full px-4 py-2 text-center text-sm transition ${
                activeTab === 'GUEST'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="font-bold text-slate-900">{currentGuests}</span> người
            </button>

            <button
              type="submit"
              aria-label="Tìm kiếm"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white shadow-sm transition hover:bg-teal-700"
            >
              <Search size={18} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </form>
    );
  };

  // Desktop Popover
  const popoverNode =
    !isMobile && !modalOpen && activeTab && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            {renderTabContent(activeTab, false)}
          </div>,
          document.body
        )
      : null;

  // Mobile Bottom Sheet
  const mobileSheetNode =
    isMobile && !modalOpen && mobileSheetOpen && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[10000] flex flex-col justify-end sm:hidden">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
              onClick={() => setMobileSheetOpen(false)}
            />

            {/* Sheet */}
            <div className="relative flex max-h-[88dvh] flex-col rounded-t-3xl bg-white shadow-2xl">
              {/* Drag handle + Header */}
              <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-2.5">
                <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-slate-300" />
                <div className="flex items-center justify-between">
                  <span className="text-base font-extrabold text-slate-900">
                    Tìm kiếm chỗ nghỉ
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    aria-label="Đóng"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Tab switcher */}
                <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1">
                  {[
                    { id: 'CITY', label: 'Tỉnh/TP' },
                    { id: 'WARD', label: 'Phường/Xã' },
                    { id: 'DATE', label: 'Ngày' },
                    { id: 'GUEST', label: 'Khách' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`rounded-xl py-2 text-xs font-bold transition ${
                        activeTab === item.id
                          ? 'bg-white text-teal-700 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                {renderTabContent(activeTab || 'CITY', true)}
              </div>

              {/* Footer */}
              <div className="shrink-0 flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-sm font-semibold text-slate-600 underline"
                >
                  Đặt lại
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-2 rounded-full bg-teal-600 px-6 py-3 text-sm font-bold text-white shadow-sm active:bg-teal-700"
                >
                  <Search size={16} strokeWidth={2.5} />
                  Tìm kiếm
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const stickyBarNode =
    enableSticky && !modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-hidden={!isStuck}
            style={{ top: activeStickyTop, zIndex: 9990 }}
            className={`fixed inset-x-0 border-b border-slate-200/90 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-md transition-[top,transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform sm:px-4 sm:py-2.5 ${
              isStuck
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-4 opacity-0'
            }`}
          >
            {renderPillBar(true)}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative mx-auto w-full max-w-5xl">
      <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />

      <div style={isStuck ? { height: formHeight } : undefined}>
        <div
          className={`transition-opacity duration-200 ${
            isStuck ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          {renderPillBar(false)}
        </div>
      </div>

      {stickyBarNode}
      {popoverNode}
      {mobileSheetNode}

      {showAmenities && (
        <div className="mt-3 flex flex-col justify-between gap-2 border-t border-slate-100 pt-3 sm:mt-4 sm:gap-3 sm:pt-4 md:flex-row md:items-start">
          {/* Mobile: cuộn ngang 1 dòng gọn gàng; Desktop: flex-wrap như cũ */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pb-0 [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">
              Tiện ích:
            </span>
            {visibleAmenities.map((am) => {
              const label = am.name;
              const active = selectedAmenities.includes(label);
              return (
                <button
                  key={am._id || label}
                  type="button"
                  onClick={() => onToggleAmenity?.(label)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500'
                  }`}
                >
                  {am.icon && <AmenityIcon name={am.icon} size={13} />}
                  <span>{label}</span>
                </button>
              );
            })}

            {hiddenAmenitiesCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllAmenities((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-teal-600 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-100"
              >
                {showAllAmenities ? 'Thu gọn' : `+${hiddenAmenitiesCount} tiện ích`}
              </button>
            )}
          </div>

          {onResetFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="shrink-0 self-start pt-0.5 text-xs font-semibold text-slate-500 underline hover:text-teal-700 sm:pt-1 md:self-auto"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      )}
    </div>
  );
}