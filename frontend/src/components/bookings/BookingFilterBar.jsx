import { useMemo } from 'react';
import { Calendar, RotateCcw, Search, Table2 } from 'lucide-react';
import Button from '../ui/Button';
import { STATUS_OPTIONS } from '../../lib/bookingHelpers';

const VIEW_MODES = [
  { id: 'TABLE', label: 'Bảng', Icon: Table2 },
  { id: 'CALENDAR', label: 'Lịch', Icon: Calendar },
];

export default function BookingFilterBar({
  bookings = [],
  statusFilter,
  onStatusFilterChange,
  phone,
  onPhoneChange,
  onSearchSubmit,
  viewMode = 'TABLE',
  onViewModeChange,
}) {
  const statusCounts = useMemo(
    () =>
      bookings.reduce((acc, item) => {
        const key = String(item.status || 'CONFIRMED').toUpperCase();
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {}),
    [bookings]
  );

  const pendingCount = statusCounts.PENDING || 0;
  const hasActiveFilter = statusFilter !== 'ALL' || Boolean(phone?.trim());

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
      {/* Trái: Chuyển view + Lọc trạng thái gọn */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
          {VIEW_MODES.map(({ id, label, Icon }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onViewModeChange?.(id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 transition ${
                  active
                    ? id === 'CALENDAR'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Lọc trạng thái đơn"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 outline-none transition focus:border-teal-600 focus:bg-white"
        >
          <option value="ALL">Tất cả trạng thái ({bookings.length})</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label} ({statusCounts[opt.value] || 0})
            </option>
          ))}
        </select>

        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() =>
              onStatusFilterChange(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')
            }
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              statusFilter === 'PENDING'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            Chờ duyệt ({pendingCount})
          </button>
        )}
      </div>

      {/* Phải: Tra cứu SĐT + Reset */}
      <form onSubmit={onSearchSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 sm:w-56">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            placeholder="Tra cứu SĐT..."
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white"
          />
        </div>

        <Button type="submit" className="h-9 px-3.5 text-xs">
          Tìm
        </Button>

        {hasActiveFilter && (
          <button
            type="button"
            title="Xóa bộ lọc"
            onClick={() => {
              onStatusFilterChange('ALL');
              onPhoneChange('');
            }}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw size={13} />
          </button>
        )}
      </form>
    </div>
  );
}