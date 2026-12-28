import { X } from 'lucide-react';
import { STATUS_OPTIONS } from '../../lib/bookingHelpers';

export default function BookingEditModal({
  row,
  form,
  onChange,
  onClose,
  onSubmit,
  saving,
  includeEmail = false,
  notePlaceholder = 'Ghi chú xử lý...',
}) {
  if (!row) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Chỉnh sửa đơn #{row.bookingCode}
            </h2>
            <p className="text-xs text-slate-500">{row.accommodationId?.title || ''}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-3.5 text-xs">
          <div className={`grid gap-3 ${includeEmail ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <div>
              <label className="mb-1 block font-bold text-slate-700">Tên khách hàng</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => onChange((f) => ({ ...f, fullName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">Số điện thoại</label>
              <input
                required
                value={form.phone}
                onChange={(e) => onChange((f) => ({ ...f, phone: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {includeEmail && (
              <div>
                <label className="mb-1 block font-bold text-slate-700">Email</label>
                <input
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => onChange((f) => ({ ...f, email: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-700">Trạng thái đơn</label>
            <select
              value={form.status}
              onChange={(e) => onChange((f) => ({ ...f, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {row.bookingType === 'VIEWING' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Ngày hẹn xem</label>
                <input
                  type="date"
                  value={form.appointmentDate}
                  onChange={(e) => onChange((f) => ({ ...f, appointmentDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Khung giờ hẹn</label>
                <input
                  value={form.timeSlot}
                  onChange={(e) => onChange((f) => ({ ...f, timeSlot: e.target.value }))}
                  placeholder="VD: 09:00 - 10:00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : row.stayBookingMode === 'HOURLY' ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Ngày nhận phòng</label>
                <input
                  type="date"
                  value={form.bookingDate}
                  onChange={(e) => onChange((f) => ({ ...f, bookingDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Giờ đến</label>
                <input
                  value={form.checkInTime}
                  onChange={(e) => onChange((f) => ({ ...f, checkInTime: e.target.value }))}
                  placeholder="14:00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Số giờ thuê</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={form.durationHours}
                  onChange={(e) =>
                    onChange((f) => ({ ...f, durationHours: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Ngày nhận phòng</label>
                <input
                  type="date"
                  value={form.checkInDate}
                  onChange={(e) => onChange((f) => ({ ...f, checkInDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Ngày trả phòng</label>
                <input
                  type="date"
                  value={form.checkOutDate}
                  onChange={(e) => onChange((f) => ({ ...f, checkOutDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-bold text-slate-700">Ghi chú xử lý</label>
            <textarea
              rows={2}
              value={form.note}
              onChange={(e) => onChange((f) => ({ ...f, note: e.target.value }))}
              placeholder={notePlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}