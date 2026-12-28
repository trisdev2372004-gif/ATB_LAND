import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Edit3 } from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import BookingCalendarView from '../../components/bookings/BookingCalendarView';
import BookingFilterBar from '../../components/bookings/BookingFilterBar';
import BookingEditModal from '../../components/bookings/BookingEditModal';
import BookingCancelModal from '../../components/bookings/BookingCancelModal';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';
import {
  STATUS_OPTIONS,
  getBookingTimeLabel,
  getCustomerTotal,
  getStatusMeta,
  patchBookingRequest,
  toInputDate,
} from '../../lib/bookingHelpers';

const EMPTY_EDIT_FORM = {
  fullName: '',
  phone: '',
  status: 'CONFIRMED',
  bookingDate: '',
  checkInTime: '',
  checkOutTime: '',
  durationHours: 2,
  checkInDate: '',
  checkOutDate: '',
  appointmentDate: '',
  timeSlot: '',
  note: '',
};

export default function HostBookingsPage() {
  const { user } = useAuth();
  const [phone, setPhone] = useState('');
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('TABLE'); // 'TABLE' | 'CALENDAR'
  const [reloadTick, setReloadTick] = useState(0);
  const [updatingId, setUpdatingId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [editingRow, setEditingRow] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const [cancellingRow, setCancellingRow] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

  const { data, loading } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');

    const [bookingsRes, accRes, rentalRes] = await Promise.all([
      api.bookings.getAll(submittedPhone ? { phone: submittedPhone } : {}),
      api.accommodations.getMine().catch(() => ({ data: [] })),
      api.rentalRooms.getMine().catch(() => ({ data: [] })),
    ]);

    if (isAdmin || !currentUserId) {
      return bookingsRes.data || [];
    }

    const myAccIds = new Set(
      (accRes.data || [])
        .filter((a) => String(typeof a.hostId === 'object' ? a.hostId?._id : a.hostId) === currentUserId)
        .map((a) => String(a._id))
    );
    const myRentalIds = new Set(
      (rentalRes.data || [])
        .filter((r) => String(typeof r.hostId === 'object' ? r.hostId?._id : r.hostId) === currentUserId)
        .map((r) => String(r._id))
    );

    return (bookingsRes.data || []).filter((b) => {
      const aId = typeof b.accommodationId === 'object' ? b.accommodationId?._id : b.accommodationId;
      const rId = typeof b.rentalRoomId === 'object' ? b.rentalRoomId?._id : b.rentalRoomId;
      return myAccIds.has(String(aId)) || myRentalIds.has(String(rId));
    });
  }, [submittedPhone, user?.id, user?._id, isAdmin, reloadTick]);

  const filteredData = useMemo(() => {
    const list = data || [];
    if (statusFilter === 'ALL') return list;
    return list.filter((item) => String(item.status || 'CONFIRMED').toUpperCase() === statusFilter);
  }, [data, statusFilter]);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  async function handleQuickStatusChange(row, nextStatus) {
    if (nextStatus === 'CANCELLED') {
      setCancellingRow(row);
      setCancelReason(row.cancelReason || '');
      return;
    }
    setUpdatingId(row._id);
    try {
      await patchBookingRequest(`/bookings/${row._id}/status`, { status: nextStatus });
      notify(`Đã cập nhật trạng thái đơn #${row.bookingCode} → ${getStatusMeta(nextStatus).label}`);
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setUpdatingId('');
    }
  }

  function openEditModal(row) {
    setEditingRow(row);
    setEditForm({
      fullName: row.guestInfo?.fullName || '',
      phone: row.guestInfo?.phone || '',
      status: String(row.status || 'CONFIRMED').toUpperCase(),
      bookingDate: toInputDate(row.hourlyBooking?.bookingDate),
      checkInTime: row.hourlyBooking?.checkInTime || '',
      checkOutTime: row.hourlyBooking?.checkOutTime || '',
      durationHours: Number(row.hourlyBooking?.durationHours || 2),
      checkInDate: toInputDate(row.overnightOrDailyBooking?.checkInDate),
      checkOutDate: toInputDate(row.overnightOrDailyBooking?.checkOutDate),
      appointmentDate: toInputDate(row.viewingSchedule?.appointmentTime),
      timeSlot: row.viewingSchedule?.timeSlot || '',
      note: row.note || row.viewingSchedule?.note || '',
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingRow) return;
    setSavingEdit(true);
    try {
      const payload = {
        status: editForm.status,
        note: editForm.note,
        guestInfo: { fullName: editForm.fullName, phone: editForm.phone },
      };
      if (editingRow.bookingType === 'VIEWING') {
        payload.viewingSchedule = {
          ...(editForm.appointmentDate ? { appointmentTime: `${editForm.appointmentDate}T09:00:00` } : {}),
          timeSlot: editForm.timeSlot,
          note: editForm.note,
        };
      } else if (editingRow.stayBookingMode === 'HOURLY') {
        payload.hourlyBooking = {
          bookingDate: editForm.bookingDate,
          checkInTime: editForm.checkInTime,
          checkOutTime: editForm.checkOutTime,
          durationHours: Number(editForm.durationHours || 2),
        };
      } else {
        payload.overnightOrDailyBooking = {
          checkInDate: editForm.checkInDate,
          checkOutDate: editForm.checkOutDate,
        };
      }
      await patchBookingRequest(`/bookings/${editingRow._id}`, payload);
      notify(`Đã cập nhật đơn #${editingRow.bookingCode}`);
      setEditingRow(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmCancel(e) {
    e.preventDefault();
    if (!cancellingRow) return;
    setSubmittingCancel(true);
    try {
      await patchBookingRequest(`/bookings/${cancellingRow._id}/status`, {
        status: 'CANCELLED',
        cancelReason: cancelReason.trim() || 'Chủ cơ sở hủy đơn',
      });
      notify(`Đã hủy đơn #${cancellingRow.bookingCode}`);
      setCancellingRow(null);
      setCancelReason('');
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSubmittingCancel(false);
    }
  }

  const columns = [
    {
      header: 'Mã đơn',
      render: (row) => (
        <div>
          <div className="font-mono font-bold text-slate-900">{row.bookingCode}</div>
          <div className="text-[11px] text-slate-500">{row.accommodationId?.title || ''}</div>
        </div>
      ),
    },
    {
      header: 'Khách hàng',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.guestInfo?.fullName || '—'}</div>
          <div className="text-xs text-slate-500">{row.guestInfo?.phone || ''}</div>
        </div>
      ),
    },
    {
      header: 'Phòng & Gói đã chọn',
      render: (row) =>
        row.bookingType === 'STAY' ? (
          <div>
            <div className="font-medium text-slate-800">
              Phòng {row.selectedSelection?.roomNumber || '—'} • {row.selectedSelection?.packageName || '—'}
            </div>
            <div className="text-xs text-slate-500">{row.stayBookingMode}</div>
          </div>
        ) : (
          <span className="text-xs font-semibold text-indigo-700">Lịch hẹn xem phòng trọ</span>
        ),
    },
    {
      header: 'Thời gian',
      render: (row) => <span className="text-xs text-slate-700">{getBookingTimeLabel(row)}</span>,
    },
    {
      header: 'Khách trả / Host nhận',
      render: (row) =>
        row.bookingType === 'STAY' ? (
          <div>
            <div className="font-semibold text-slate-900">
              Host nhận: {formatVND(row.profitSummary?.hostSubtotal ?? getCustomerTotal(row))}
            </div>
            <div className="text-xs text-slate-500">
              Khách trả: {formatVND(getCustomerTotal(row))}
            </div>
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-500">Hẹn xem phòng</span>
        ),
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const meta = getStatusMeta(row.status);
        return (
          <div className="space-y-1">
            <select
              disabled={updatingId === row._id}
              value={meta.value}
              onChange={(e) => handleQuickStatusChange(row, e.target.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold outline-none ${meta.badge}`}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-white text-slate-800">
                  {opt.label}
                </option>
              ))}
            </select>
            {row.cancelReason && meta.value === 'CANCELLED' && (
              <div className="max-w-[160px] truncate text-[11px] text-rose-600" title={row.cancelReason}>
                Lý do: {row.cancelReason}
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Thao tác',
      render: (row) => {
        const isCancelled = String(row.status || '').toUpperCase() === 'CANCELLED';
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700"
            >
              <Edit3 size={13} /> Sửa
            </button>
            {!isCancelled && (
              <button
                type="button"
                onClick={() => {
                  setCancellingRow(row);
                  setCancelReason('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Ban size={13} /> Hủy
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <BookingFilterBar
        bookings={data || []}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        phone={phone}
        onPhoneChange={setPhone}
        onSearchSubmit={(e) => {
          e.preventDefault();
          setSubmittedPhone(phone.trim());
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {feedback.text && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <CheckCircle2 size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải...
        </div>
      ) : viewMode === 'CALENDAR' ? (
        <BookingCalendarView
          bookings={filteredData}
          statusOptions={STATUS_OPTIONS}
          role={isAdmin ? 'ADMIN' : 'HOST'}
          updatingId={updatingId}
          onQuickStatusChange={handleQuickStatusChange}
          onEditBooking={openEditModal}
          onCancelBooking={(row) => {
            setCancellingRow(row);
            setCancelReason('');
          }}
        />
      ) : (
        <DataTable columns={columns} data={filteredData} />
      )}

      <BookingEditModal
        row={editingRow}
        form={editForm}
        onChange={setEditForm}
        onClose={() => setEditingRow(null)}
        onSubmit={handleSaveEdit}
        saving={savingEdit}
        notePlaceholder="Ghi chú của lễ tân / chủ cơ sở..."
      />

      <BookingCancelModal
        row={cancellingRow}
        reason={cancelReason}
        onReasonChange={setCancelReason}
        onClose={() => setCancellingRow(null)}
        onConfirm={handleConfirmCancel}
        submitting={submittingCancel}
      />
    </div>
  );
}
