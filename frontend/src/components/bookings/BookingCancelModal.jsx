export default function BookingCancelModal({
  row,
  reason,
  onReasonChange,
  onClose,
  onConfirm,
  submitting,
}) {
  if (!row) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="text-base font-extrabold text-rose-700">
          Hủy đặt phòng #{row.bookingCode}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Sau khi hủy, khung giờ/ngày của phòng{' '}
          <strong>{row.selectedSelection?.roomNumber || ''}</strong> sẽ được mở lại trên hệ thống.
        </p>

        <form onSubmit={onConfirm} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-bold text-slate-700">Lý do hủy đơn</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="VD: Khách báo hủy lịch, hết phòng trống..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50"
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {submitting ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}