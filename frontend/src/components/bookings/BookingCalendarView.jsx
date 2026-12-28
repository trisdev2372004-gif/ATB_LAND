import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Phone,
  Search,
  User,
  X,
} from 'lucide-react';
import { formatDateVN, formatVND } from '../../lib/utils';

const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const START_HOUR = 0;
const END_HOUR = 24;
const HOUR_HEIGHT = 64;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => i + START_HOUR);
const TOTAL_GRID_HEIGHT = HOURS.length * HOUR_HEIGHT;

const STATUS_STYLE_MAP = {
  PENDING: { pill: 'bg-amber-500 text-white border-amber-600', dot: 'bg-amber-500' },
  CONFIRMED: { pill: 'bg-teal-600 text-white border-teal-700', dot: 'bg-teal-600' },
  CHECKED_IN: { pill: 'bg-sky-600 text-white border-sky-700', dot: 'bg-sky-600' },
  COMPLETED: { pill: 'bg-emerald-600 text-white border-emerald-700', dot: 'bg-emerald-600' },
  CANCELLED: { pill: 'bg-rose-600 text-white border-rose-700', dot: 'bg-rose-600' },
  NO_SHOW: { pill: 'bg-slate-600 text-white border-slate-700', dot: 'bg-slate-600' },
};

function toDateKey(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function startOfWeekSunday(dateInput) {
  const d = new Date(dateInput);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function addDays(dateInput, days) {
  const d = new Date(dateInput);
  d.setDate(d.getDate() + days);
  return d;
}

function parseTimeToMinutes(timeStr, fallbackHour = 14) {
  if (!timeStr) return fallbackHour * 60;
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return fallbackHour * 60;
  return Math.min(23, Math.max(0, Number(m[1]))) * 60 + Math.min(59, Math.max(0, Number(m[2])));
}

function formatMinutesHHMM(totalMin) {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMin)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(
    2,
    '0'
  )}`;
}

function getPropertyId(row) {
  const acc = row?.accommodationId;
  if (acc && typeof acc === 'object') return String(acc._id || acc.id || '');
  return String(acc || '');
}

function getPropertyTitle(row) {
  const acc = row?.accommodationId;
  if (acc && typeof acc === 'object' && acc.title) return acc.title;
  return row?.selectedSelection?.propertyName || 'Cơ sở chưa đặt tên';
}

function formatRoomLabel(row) {
  const raw = String(row?.selectedSelection?.roomNumber || '').trim();
  if (!raw) return `#${row?.bookingCode || ''}`;
  return /^(p\.|phòng)/i.test(raw) ? raw : `Phòng ${raw}`;
}

function parseBookingSchedule(row) {
  const status = String(row?.status || 'CONFIRMED').toUpperCase();
  if (row?.bookingType === 'VIEWING') {
    const dt = new Date(row?.viewingSchedule?.appointmentTime || row?.createdAt || Date.now());
    const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
    const [sPart, ePart] = String(row?.viewingSchedule?.timeSlot || '')
      .split(/[-–]/)
      .map((s) => s.trim());
    const startMin = sPart
      ? parseTimeToMinutes(sPart, safeDt.getHours() || 9)
      : safeDt.getHours() * 60 + safeDt.getMinutes();
    const endMin = ePart ? parseTimeToMinutes(ePart, startMin / 60 + 1) : startMin + 60;
    return {
      startDate: safeDt,
      endDate: safeDt,
      startMin,
      endMin: Math.max(startMin + 30, endMin),
      timeLabel: `${formatMinutesHHMM(startMin)} – ${formatMinutesHHMM(
        Math.max(startMin + 30, endMin)
      )} (Xem phòng)`,
      status,
    };
  }
  if (row?.stayBookingMode === 'HOURLY' && row?.hourlyBooking) {
    const base = new Date(row.hourlyBooking.bookingDate || row.createdAt || Date.now());
    const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
    const startMin = parseTimeToMinutes(row.hourlyBooking.checkInTime, 14);
    const durationHours = Math.max(0.5, Number(row.hourlyBooking.durationHours || 2));
    const endMin = row.hourlyBooking.checkOutTime
      ? Math.max(
          startMin + 30,
          parseTimeToMinutes(row.hourlyBooking.checkOutTime, startMin / 60 + durationHours)
        )
      : startMin + durationHours * 60;
    return {
      startDate: safeBase,
      endDate: safeBase,
      startMin,
      endMin,
      timeLabel: `${formatMinutesHHMM(startMin)} – ${formatMinutesHHMM(endMin)} (${durationHours}h)`,
      status,
    };
  }
  const checkIn = new Date(row?.overnightOrDailyBooking?.checkInDate || row?.createdAt || Date.now());
  const checkOut = new Date(row?.overnightOrDailyBooking?.checkOutDate || checkIn);
  const safeIn = Number.isNaN(checkIn.getTime()) ? new Date() : checkIn;
  const safeOut = Number.isNaN(checkOut.getTime()) ? safeIn : checkOut;
  return {
    startDate: safeIn,
    endDate: safeOut,
    startMin: 14 * 60,
    endMin: 12 * 60,
    timeLabel: `${formatDateVN(safeIn)} → ${formatDateVN(safeOut)}`,
    isMultiDay: toDateKey(safeIn) !== toDateKey(safeOut),
    status,
  };
}

function layoutDayEvents(dayRows, dayKey) {
  const events = dayRows.map((row) => {
    const info = parseBookingSchedule(row);
    const startKey = toDateKey(info.startDate);
    const endKey = toDateKey(info.endDate);
    let startMin = info.startMin;
    let endMin = info.endMin;
    if (info.isMultiDay) {
      if (dayKey === startKey) endMin = 24 * 60;
      else if (dayKey === endKey) startMin = 0;
      else {
        startMin = 0;
        endMin = 24 * 60;
      }
    }
    startMin = Math.max(START_HOUR * 60, Math.min(END_HOUR * 60 - 30, startMin));
    endMin = Math.max(startMin + 30, Math.min(END_HOUR * 60, endMin));
    return { row, info, startMin, endMin };
  });

  events.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const clusters = [];
  let current = [];
  let maxEnd = -1;
  for (const ev of events) {
    if (!current.length || ev.startMin < maxEnd) {
      current.push(ev);
      maxEnd = Math.max(maxEnd, ev.endMin);
    } else {
      clusters.push(current);
      current = [ev];
      maxEnd = ev.endMin;
    }
  }
  if (current.length) clusters.push(current);

  const positioned = [];
  for (const cluster of clusters) {
    const laneEnds = [];
    const placed = cluster.map((ev) => {
      let laneIndex = laneEnds.findIndex((end) => end <= ev.startMin);
      if (laneIndex === -1) {
        laneIndex = laneEnds.length;
        laneEnds.push(ev.endMin);
      } else {
        laneEnds[laneIndex] = ev.endMin;
      }
      return { ...ev, laneIndex };
    });
    const totalLanes = Math.max(1, laneEnds.length);
    for (const item of placed) {
      positioned.push({
        ...item,
        totalLanes,
        topPx: ((item.startMin - START_HOUR * 60) / 60) * HOUR_HEIGHT,
        heightPx: Math.max(28, ((item.endMin - item.startMin) / 60) * HOUR_HEIGHT - 2),
      });
    }
  }
  return positioned;
}

function getBookingMoneyText(row, mode = 'HOST') {
  if (row?.bookingType !== 'STAY') return 'Hẹn xem phòng';
  const customerTotal =
    row?.profitSummary?.customerTotal ??
    (row?.stayBookingMode === 'HOURLY'
      ? row?.hourlyBooking?.estimatedTotal || 0
      : row?.overnightOrDailyBooking?.estimatedTotal || 0);
  if (mode === 'ADMIN') {
    const profit = row?.profitSummary?.platformProfit;
    return profit !== undefined
      ? `${formatVND(customerTotal)} (+${formatVND(profit)})`
      : formatVND(customerTotal);
  }
  return formatVND(row?.profitSummary?.hostSubtotal ?? customerTotal);
}

function buildMiniMonth(anchorDate) {
  const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, idx) => addDays(start, idx));
}

export default function BookingCalendarView({
  bookings = [],
  statusOptions = [],
  role = 'HOST',
  updatingId = '',
  onQuickStatusChange,
  onEditBooking,
  onCancelBooking,
}) {
  const timeScrollRef = useRef(null);
  const [viewMode, setViewMode] = useState('WEEK');
  const [anchorDate, setAnchorDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [selectedPropertyId, setSelectedPropertyId] = useState('ALL');
  const [selectedStatuses, setSelectedStatuses] = useState(() => statusOptions.map((s) => s.value));
  const [keyword, setKeyword] = useState('');
  const [selectedBooking, setSelectedBooking] = useState(null);

  useEffect(() => {
    if (viewMode === 'MONTH') return;
    if (timeScrollRef.current) timeScrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
  }, [viewMode]);

  const properties = useMemo(() => {
    const map = new Map();
    for (const row of bookings) {
      const id = getPropertyId(row);
      if (!id) continue;
      if (!map.has(id)) map.set(id, { id, title: getPropertyTitle(row), count: 0 });
      map.get(id).count += 1;
    }
    return Array.from(map.values());
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return bookings.filter((row) => {
      if (selectedPropertyId !== 'ALL' && getPropertyId(row) !== selectedPropertyId) return false;
      const status = String(row.status || 'CONFIRMED').toUpperCase();
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(status)) return false;
      if (!q) return true;
      return [
        row.bookingCode,
        row.guestInfo?.fullName,
        row.guestInfo?.phone,
        row.selectedSelection?.roomNumber,
        getPropertyTitle(row),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [bookings, selectedPropertyId, selectedStatuses, keyword]);

  const visibleDays = useMemo(() => {
    if (viewMode === 'DAY') return [new Date(anchorDate)];
    if (viewMode === 'WEEK') {
      const start = startOfWeekSunday(anchorDate);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    return buildMiniMonth(anchorDate);
  }, [anchorDate, viewMode]);

  const miniMonthDays = useMemo(() => buildMiniMonth(anchorDate), [anchorDate]);

  const titleText = useMemo(() => {
    if (viewMode === 'DAY') {
      return `Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()} • Ngày ${anchorDate.getDate()}`;
    }
    if (viewMode === 'WEEK') {
      const start = startOfWeekSunday(anchorDate);
      const end = addDays(start, 6);
      return start.getMonth() === end.getMonth()
        ? `Tháng ${start.getMonth() + 1}, ${start.getFullYear()}`
        : `Tháng ${start.getMonth() + 1} – Tháng ${end.getMonth() + 1}, ${end.getFullYear()}`;
    }
    return `Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()}`;
  }, [anchorDate, viewMode]);

  const now = new Date();
  const todayKey = toDateKey(now);
  const nowTopPx = ((now.getHours() * 60 + now.getMinutes() - START_HOUR * 60) / 60) * HOUR_HEIGHT;

  const getBookingsForDay = (day) => {
    const key = toDateKey(day);
    return filteredBookings.filter((row) => {
      const info = parseBookingSchedule(row);
      const startKey = toDateKey(info.startDate);
      const endKey = toDateKey(info.endDate);
      if (row.stayBookingMode === 'HOURLY' || row.bookingType === 'VIEWING') return startKey === key;
      return key >= startKey && key <= endKey;
    });
  };

  const activeDetailRow = selectedBooking
    ? bookings.find((b) => b._id === selectedBooking._id) || selectedBooking
    : null;

  return (
    <div className="flex h-[78dvh] min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <CalendarIcon size={18} className="text-teal-700" />
          <button
            type="button"
            onClick={() => {
              const d = new Date();
              d.setHours(0, 0, 0, 0);
              setAnchorDate(d);
            }}
            className="rounded-full border border-slate-300 px-3.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Hôm nay
          </button>
          <div className="flex rounded-full border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() =>
                setAnchorDate((p) => {
                  const n = new Date(p);
                  if (viewMode === 'DAY') n.setDate(n.getDate() - 1);
                  else if (viewMode === 'WEEK') n.setDate(n.getDate() - 7);
                  else n.setMonth(n.getMonth() - 1);
                  return n;
                })
              }
              className="rounded-full p-1.5 hover:bg-white"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() =>
                setAnchorDate((p) => {
                  const n = new Date(p);
                  if (viewMode === 'DAY') n.setDate(n.getDate() + 1);
                  else if (viewMode === 'WEEK') n.setDate(n.getDate() + 7);
                  else n.setMonth(n.getMonth() + 1);
                  return n;
                })
              }
              className="rounded-full p-1.5 hover:bg-white"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <span className="text-sm font-extrabold text-slate-900">{titleText}</span>
        </div>

        <div className="flex rounded-full border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
          {[
            { id: 'DAY', label: 'Ngày' },
            { id: 'WEEK', label: 'Tuần' },
            { id: 'MONTH', label: 'Tháng' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`rounded-full px-3 py-1 ${
                viewMode === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 space-y-4 overflow-y-auto border-b border-slate-200 bg-slate-50/70 p-3.5 md:w-72 md:border-b-0 md:border-r">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Mã đơn, khách, SĐT, phòng..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-teal-600"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="mb-2 text-xs font-extrabold text-slate-800">
              Tháng {anchorDate.getMonth() + 1}, {anchorDate.getFullYear()}
            </div>
            <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
              {WEEKDAYS_SHORT.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
              {miniMonthDays.map((d) => {
                const key = toDateKey(d);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAnchorDate(new Date(d))}
                    className={`h-7 rounded-full font-semibold ${
                      key === toDateKey(anchorDate)
                        ? 'bg-teal-600 text-white'
                        : key === todayKey
                          ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-500'
                          : d.getMonth() === anchorDate.getMonth()
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-300'
                    }`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-500">
              <Building2 size={13} /> Cơ sở lưu trú
            </div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setSelectedPropertyId('ALL')}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold ${
                  selectedPropertyId === 'ALL'
                    ? 'bg-teal-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Tất cả cơ sở</span>
                <span>{bookings.length}</span>
              </button>
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPropertyId(p.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                    selectedPropertyId === p.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{p.title}</span>
                  <span>{p.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-extrabold uppercase text-slate-500">
              Màu theo trạng thái
            </div>
            <div className="space-y-1.5">
              {statusOptions.map((opt) => (
                <label
                  key={opt.value}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white"
                >
                  <input
                    type="checkbox"
                    checked={selectedStatuses.includes(opt.value)}
                    onChange={() =>
                      setSelectedStatuses((prev) =>
                        prev.includes(opt.value)
                          ? prev.filter((x) => x !== opt.value)
                          : [...prev, opt.value]
                      )
                    }
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      (STATUS_STYLE_MAP[opt.value] || STATUS_STYLE_MAP.CONFIRMED).dot
                    }`}
                  />
                  <span className="truncate">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
          {viewMode === 'MONTH' ? (
            <div className="grid flex-1 grid-cols-7 grid-rows-[auto_repeat(6,minmax(96px,1fr))] overflow-auto">
              {WEEKDAYS_SHORT.map((wd) => (
                <div
                  key={wd}
                  className="sticky top-0 z-10 border-b border-r border-slate-200 bg-slate-50 py-2 text-center text-xs font-bold text-slate-500"
                >
                  {wd}
                </div>
              ))}
              {visibleDays.map((day) => {
                const key = toDateKey(day);
                const dayBookings = getBookingsForDay(day);
                return (
                  <div
                    key={key}
                    className={`border-b border-r border-slate-200 p-1.5 ${
                      day.getMonth() === anchorDate.getMonth() ? 'bg-white' : 'bg-slate-50/70'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          key === todayKey ? 'bg-blue-600 text-white' : 'text-slate-800'
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      {dayBookings.length > 0 && (
                        <span className="text-[10px] font-bold text-slate-400">
                          {dayBookings.length} đơn
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {dayBookings.slice(0, 3).map((row) => {
                        const st = STATUS_STYLE_MAP[row.status] || STATUS_STYLE_MAP.CONFIRMED;
                        return (
                          <button
                            key={row._id}
                            type="button"
                            onClick={() => setSelectedBooking(row)}
                            className={`block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-semibold ${st.pill}`}
                          >
                            {formatRoomLabel(row)} • {row.guestInfo?.fullName || row.bookingCode}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div ref={timeScrollRef} className="flex-1 overflow-auto">
              <div className="min-w-[680px]">
                <div
                  className="sticky top-0 z-30 grid border-b border-slate-200 bg-slate-50"
                  style={{
                    gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="border-r border-slate-200 p-2 text-center text-[11px] font-semibold text-slate-400">
                    GMT+7
                  </div>
                  {visibleDays.map((day) => {
                    const key = toDateKey(day);
                    return (
                      <div key={key} className="border-r border-slate-200 py-2 text-center">
                        <div className="text-[11px] font-bold text-slate-500">
                          {WEEKDAYS_SHORT[day.getDay()]}
                        </div>
                        <div
                          className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${
                            key === todayKey ? 'bg-blue-600 text-white' : 'text-slate-900'
                          }`}
                        >
                          {day.getDate()}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div
                  className="relative grid"
                  style={{
                    gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                    height: TOTAL_GRID_HEIGHT,
                  }}
                >
                  <div className="relative border-r border-slate-200 bg-slate-50/40">
                    {HOURS.map((hour, idx) => (
                      <div
                        key={hour}
                        style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                        className="absolute inset-x-0 border-b border-slate-100 pr-2 pt-1 text-right text-[11px] font-semibold text-slate-400"
                      >
                        {String(hour).padStart(2, '0')}:00
                      </div>
                    ))}
                  </div>

                  {visibleDays.map((day) => {
                    const key = toDateKey(day);
                    const positioned = layoutDayEvents(getBookingsForDay(day), key);
                    return (
                      <div key={key} className="relative border-r border-slate-200">
                        {HOURS.map((hour, idx) => (
                          <div
                            key={hour}
                            style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                            className="pointer-events-none absolute inset-x-0 border-b border-slate-100"
                          >
                            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100/80" />
                          </div>
                        ))}
                        {key === todayKey && (
                          <div
                            style={{ top: nowTopPx }}
                            className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                          >
                            <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-rose-500" />
                            <div className="h-[2px] flex-1 bg-rose-500" />
                          </div>
                        )}
                        {positioned.map(({ row, info, laneIndex, totalLanes, topPx, heightPx }) => {
                          const st = STATUS_STYLE_MAP[info.status] || STATUS_STYLE_MAP.CONFIRMED;
                          const widthPct = 100 / totalLanes;
                          return (
                            <button
                              key={`${row._id}-${key}`}
                              type="button"
                              onClick={() => setSelectedBooking(row)}
                              style={{
                                top: topPx + 1,
                                height: heightPx,
                                left: `calc(${laneIndex * widthPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                              }}
                              className={`absolute z-10 overflow-hidden rounded-lg border px-2 py-1 text-left text-white shadow-sm ring-1 ring-white/70 hover:z-20 ${st.pill}`}
                            >
                              <div className="truncate text-[11px] font-extrabold">
                                {formatRoomLabel(row)} • {row.guestInfo?.fullName || 'Khách'}
                              </div>
                              {heightPx >= 48 && (
                                <div className="truncate text-[10px] opacity-95">{info.timeLabel}</div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal chi tiết/tùy chỉnh booking khi bấm block */}
      {activeDetailRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="font-mono text-sm font-extrabold text-slate-900">
                  #{activeDetailRow.bookingCode}
                </div>
                <div className="text-xs font-semibold text-teal-700">
                  {getPropertyTitle(activeDetailRow)} • {formatRoomLabel(activeDetailRow)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <User size={14} className="text-slate-400" />
                <span className="font-bold">{activeDetailRow.guestInfo?.fullName || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone size={14} className="text-slate-400" />
                <span>{activeDetailRow.guestInfo?.phone || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-slate-400" />
                <span>{parseBookingSchedule(activeDetailRow).timeLabel}</span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">
                  {role === 'ADMIN' ? 'Tổng khách trả / Lợi nhuận' : 'Host nhận'}
                </div>
                <div className="text-sm font-extrabold text-slate-900">
                  {getBookingMoneyText(activeDetailRow, role)}
                </div>
              </div>
              <select
                disabled={updatingId === activeDetailRow._id}
                value={String(activeDetailRow.status || 'CONFIRMED').toUpperCase()}
                onChange={(e) => onQuickStatusChange?.(activeDetailRow, e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  const row = activeDetailRow;
                  setSelectedBooking(null);
                  onEditBooking?.(row);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-teal-500 hover:text-teal-700"
              >
                <Edit3 size={13} /> Sửa đơn
              </button>
              {String(activeDetailRow.status || '').toUpperCase() !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => {
                    const row = activeDetailRow;
                    setSelectedBooking(null);
                    onCancelBooking?.(row);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Ban size={13} /> Hủy đơn
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}