import { api, API_BASE_URL, getAuthToken } from '../api';
import { formatDateVN } from './utils';

export const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xác nhận', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'CONFIRMED', label: 'Đã xác nhận', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  { value: 'CHECKED_IN', label: 'Khách đã nhận phòng', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  { value: 'COMPLETED', label: 'Hoàn thành', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'CANCELLED', label: 'Đã hủy', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  { value: 'NO_SHOW', label: 'Khách không đến', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
];

export function getStatusMeta(status) {
  const key = String(status || 'CONFIRMED').toUpperCase();
  return (
    STATUS_OPTIONS.find((s) => s.value === key) || {
      value: key,
      label: key,
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

export function toInputDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function getBookingTimeLabel(row) {
  if (row.bookingType === 'VIEWING') {
    return `${formatDateVN(row.viewingSchedule?.appointmentTime)} ${
      row.viewingSchedule?.timeSlot ? `(${row.viewingSchedule.timeSlot})` : ''
    }`;
  }
  if (row.stayBookingMode === 'HOURLY' && row.hourlyBooking) {
    return `${formatDateVN(row.hourlyBooking.bookingDate)} • ${
      row.hourlyBooking.checkInTime || ''
    } (${row.hourlyBooking.durationHours}h)`;
  }
  return `${formatDateVN(row.overnightOrDailyBooking?.checkInDate)} → ${formatDateVN(
    row.overnightOrDailyBooking?.checkOutDate
  )}`;
}

export function getCustomerTotal(row) {
  if (row.bookingType !== 'STAY') return 0;
  if (row.profitSummary?.customerTotal !== undefined) return row.profitSummary.customerTotal;
  if (row.stayBookingMode === 'HOURLY') return row.hourlyBooking?.estimatedTotal || 0;
  return row.overnightOrDailyBooking?.estimatedTotal || 0;
}

export async function patchBookingRequest(path, body) {
  if (path.endsWith('/status') && api.bookings?.updateStatus) {
    const id = path.replace('/bookings/', '').replace('/status', '');
    return api.bookings.updateStatus(id, body);
  }
  if (!path.endsWith('/status') && api.bookings?.update) {
    const id = path.replace('/bookings/', '');
    return api.bookings.update(id, body);
  }
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || 'Cập nhật đơn đặt phòng thất bại.');
  }
  return json;
}