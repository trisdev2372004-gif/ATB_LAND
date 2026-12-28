import { useMemo, useState } from 'react';
import {
  TicketPercent,
  Search,
  Copy,
  CheckCircle2,
  Send,
  ShieldCheck,
  Clock,
  X,
} from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import Button from '../../components/ui/Button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

const INITIAL_REQUEST_FORM = {
  accommodationId: '',
  discountType: 'FIXED',
  requestedValue: 50000,
  minOrderValue: 300000,
  quantity: 30,
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  reason: '',
};

export default function HostVouchersPage() {
  const { user } = useAuth();
  const currentUserId = String(user?.id || user?._id || '');

  const [searchText, setSearchText] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [requestOpen, setRequestOpen] = useState(false);
  const [reqForm, setReqForm] = useState(INITIAL_REQUEST_FORM);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [localRequests, setLocalRequests] = useState([]);

  const { data, loading, reload } = useAsyncData(async () => {
    const [voucherRes, summaryRes, accRes, reqRes] = await Promise.all([
      api.vouchers.getAll({ assignedHostId: currentUserId }).catch(() => api.vouchers.getAll()),
      api.users.getHostPromotionSummary(currentUserId).catch(() => null),
      api.accommodations.getMine().catch(() => ({ data: [] })),
      api.vouchers.getRequests?.({ hostId: currentUserId }).catch(() => ({ data: null })),
    ]);

    const rawVouchers = voucherRes?.data || [];
    // Chỉ giữ voucher được Admin cấp riêng cho Host này
    const assignedOnly = rawVouchers.filter((v) => {
      const assignedId =
        typeof v.assignedHostId === 'object' ? v.assignedHostId?._id : v.assignedHostId;
      return String(assignedId || '') === currentUserId;
    });

    return {
      vouchers: assignedOnly,
      summary: summaryRes?.data || null,
      accommodations: accRes?.data || [],
      requests: Array.isArray(reqRes?.data) ? reqRes.data : null,
    };
  }, [currentUserId]);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  async function handleSendRequest(e) {
    e.preventDefault();
    setSubmittingReq(true);
    try {
      const payload = {
        hostId: currentUserId,
        accommodationId: reqForm.accommodationId || null,
        discountType: reqForm.discountType,
        requestedValue: Number(reqForm.requestedValue || 0),
        minOrderValue: Number(reqForm.minOrderValue || 0),
        quantity: Math.max(1, Number(reqForm.quantity || 1)),
        startDate: reqForm.startDate,
        endDate: reqForm.endDate,
        reason: reqForm.reason.trim(),
        costBearer: 'PLATFORM',
      };

      if (api.vouchers.createRequest) {
        await api.vouchers.createRequest(payload);
      } else {
        // Fallback tạm nếu chưa nối API riêng: lưu lịch sử phiên hiện tại
        setLocalRequests((prev) => [
          {
            _id: `req-${Date.now()}`,
            ...payload,
            status: 'PENDING',
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      notify('Đã gửi yêu cầu xin voucher tới Admin. Chờ Admin duyệt cấp.');
      setRequestOpen(false);
      setReqForm(INITIAL_REQUEST_FORM);
      await reload();
    } catch (err) {
      notify(err.message || 'Không gửi được yêu cầu xin voucher.', true);
    } finally {
      setSubmittingReq(false);
    }
  }

  const myRequests = data?.requests ?? localRequests;

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data?.vouchers || []).filter((v) => {
      if (!q) return true;
      return v.code?.toLowerCase().includes(q) || v.title?.toLowerCase().includes(q);
    });
  }, [data?.vouchers, searchText]);

  const columns = [
    {
      header: 'Mã Voucher',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
            {row.code}
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(row.code);
              notify(`Đã sao chép ${row.code}`);
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <Copy size={12} />
          </button>
        </div>
      ),
    },
    {
      header: 'Chương trình & Ngân sách',
      render: (row) => (
        <div>
          <div className="font-bold text-slate-900">{row.title}</div>
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700">
            <ShieldCheck size={12} /> Admin cấp • Tiền Host giữ nguyên
          </div>
        </div>
      ),
    },
    {
      header: 'Mức giảm',
      render: (row) => (
        <div>
          <div className="font-extrabold text-emerald-700">
            {row.discountType === 'PERCENT'
              ? `-${row.discountValue}%`
              : `-${formatVND(row.discountValue)}`}
          </div>
          <div className="text-[11px] text-slate-500">
            Đơn từ {formatVND(row.minOrderValue || 0)}
          </div>
        </div>
      ),
    },
    {
      header: 'Đã dùng / Giới hạn',
      render: (row) => {
        const used = Number(row.usedCount || 0);
        const total = Math.max(1, Number(row.totalQuantity || 1));
        const pct = Math.min(100, Math.round((used / total) * 100));
        return (
          <div className="min-w-[120px]">
            <div className="text-xs font-bold text-slate-700">
              {used}/{total} ({pct}%)
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      },
    },
    {
      header: 'Hiệu lực',
      render: (row) => (
        <div className="text-xs text-slate-700">
          {formatDateVN(row.startDate)} → {formatDateVN(row.endDate)}
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      render: (row) => (
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            row.isActive
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-300 bg-slate-100 text-slate-600'
          }`}
        >
          {row.isActive ? 'Đang áp dụng' : 'Tạm khóa'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <TicketPercent size={18} className="text-blue-600" />
          <span>
            Voucher Admin đã cấp: <b>{filteredList.length}</b> • Yêu cầu đang chờ:{' '}
            <b>{myRequests.filter((r) => r.status === 'PENDING').length}</b>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm mã voucher được cấp..."
              className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <Button onClick={() => setRequestOpen(true)}>
            <Send size={15} /> Xin voucher từ Admin
          </Button>
        </div>
      </div>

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
          Đang tải danh sách voucher được cấp...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredList} />
      )}

      {/* Lịch sử yêu cầu xin voucher của Host */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
          <Clock size={14} className="text-amber-600" /> Yêu cầu xin voucher đã gửi
        </div>
        {myRequests.length === 0 ? (
          <div className="text-xs text-slate-400">
            Chưa có yêu cầu nào. Bấm <b>Xin voucher từ Admin</b> để đề xuất ngân sách hỗ trợ.
          </div>
        ) : (
          <div className="space-y-2">
            {myRequests.map((req) => (
              <div
                key={req._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    {req.discountType === 'PERCENT'
                      ? `Giảm ${req.requestedValue}%`
                      : `Giảm ${formatVND(req.requestedValue)}`}
                  </span>{' '}
                  • {req.quantity} lượt • Đơn từ {formatVND(req.minOrderValue || 0)}
                  {req.reason ? ` — "${req.reason}"` : ''}
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    req.status === 'APPROVED'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : req.status === 'REJECTED'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {req.status === 'APPROVED'
                    ? 'Đã cấp'
                    : req.status === 'REJECTED'
                      ? 'Từ chối'
                      : 'Chờ Admin duyệt'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal xin voucher từ Admin */}
      {requestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Xin voucher từ Admin</h2>
                <p className="text-xs text-slate-500">
                  Voucher sau khi duyệt sẽ do sàn tài trợ, giữ nguyên payout gốc của Host.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRequestOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSendRequest} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Cơ sở áp dụng</label>
                <select
                  value={reqForm.accommodationId}
                  onChange={(e) => setReqForm({ ...reqForm, accommodationId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Tất cả cơ sở của tôi</option>
                  {(data?.accommodations || []).map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Loại giảm</label>
                  <select
                    value={reqForm.discountType}
                    onChange={(e) => setReqForm({ ...reqForm, discountType: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="FIXED">Tiền cố định (VNĐ)</option>
                    <option value="PERCENT">Phần trăm (%)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Mức giảm đề xuất *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={reqForm.requestedValue}
                    onChange={(e) => setReqForm({ ...reqForm, requestedValue: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Đơn tối thiểu (VNĐ)</label>
                  <input
                    type="number"
                    min="0"
                    value={reqForm.minOrderValue}
                    onChange={(e) => setReqForm({ ...reqForm, minOrderValue: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Số lượng cần cấp *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={reqForm.quantity}
                    onChange={(e) => setReqForm({ ...reqForm, quantity: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Từ ngày *</label>
                  <input
                    type="date"
                    required
                    value={reqForm.startDate}
                    onChange={(e) => setReqForm({ ...reqForm, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Đến ngày *</label>
                  <input
                    type="date"
                    required
                    value={reqForm.endDate}
                    onChange={(e) => setReqForm({ ...reqForm, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">Lý do xin voucher</label>
                <textarea
                  rows={2}
                  value={reqForm.reason}
                  onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })}
                  placeholder="VD: Đẩy công suất phòng ngày thường, chạy chiến dịch cuối tuần..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <Button type="button" variant="secondary" onClick={() => setRequestOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={submittingReq}>
                  {submittingReq ? 'Đang gửi...' : 'Gửi yêu cầu'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}