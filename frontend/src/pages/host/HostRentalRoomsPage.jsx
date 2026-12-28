import { useMemo, useRef, useState } from 'react';
import { Plus, Pencil, X, Eye, EyeOff, Home, MapPin, Users, Search } from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import AmenityIcon from '../../components/ui/AmenityIcon';
import MediaUploader from '../../components/ui/MediaUploader';
import LocationSelector from '../../components/ui/LocationSelector';
import RentalMediaEditor from '../../components/rental/RentalMediaEditor';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';
import {
  CATEGORY_LABEL_MAP,
  RENTAL_CATEGORIES,
  RENTAL_STATUS_META,
  getRentalMediaUrl,
  getRentalVideoPosterUrl,
  isRentalVideoMedia,
  normalizeRentalMediaList,
} from '../../lib/rentalRoomHelpers';

const INITIAL_FORM = {
  title: '',
  category: 'STUDIO',
  description: '',
  city: 'Thành phố Huế',
  ward: 'Phường Thuận Hóa',
  addressDetail: '',
  latitude: 16.4637,
  longitude: 107.5905,
  monthlyRent: 3000000,
  electricityPrice: 3500,
  waterPrice: 25000,
  area: 25,
  maxOccupants: 2,
  totalRooms: 1,
  availableRooms: 1,
  amenityIds: [],
  media: [],
};

export default function HostRentalRoomsPage() {
  const { user } = useAuth();
  const formRef = useRef(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [rentalRes, amRes] = await Promise.all([
      api.rentalRooms.getMine(),
      api.amenities.getAll({ target: 'RENTAL_ROOM' }),
    ]);

    const mine = (rentalRes.data || []).filter((item) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof item.hostId === 'object' ? item.hostId?._id : item.hostId;
      return String(ownerId) === currentUserId;
    });

    return { rooms: mine, amenities: amRes.data || [] };
  }, [user?.id, user?._id, user?.role]);

  const myRooms = data?.rooms || [];

  const counts = useMemo(
    () => ({
      ALL: myRooms.length,
      PENDING: myRooms.filter((r) => String(r.status || '').toUpperCase() === 'PENDING').length,
      ACTIVE: myRooms.filter((r) => String(r.status || '').toUpperCase() === 'ACTIVE').length,
      INACTIVE: myRooms.filter((r) => String(r.status || '').toUpperCase() === 'INACTIVE').length,
    }),
    [myRooms]
  );

  const filteredRooms = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return myRooms.filter((room) => {
      if (statusFilter !== 'ALL' && String(room.status || '').toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [room.title, room.location?.addressDetail, room.location?.ward, room.location?.city]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [myRooms, statusFilter, searchText]);

  function openCreateForm() {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditForm(row) {
    const coords = row.location?.geo?.coordinates || [];
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    const avail = Number(row.specs?.availableRooms ?? 1);
    const total = Number(row.specs?.totalRooms ?? Math.max(avail, 1));

    setEditingId(row._id);
    setForm({
      title: row.title || '',
      category: row.category || 'STUDIO',
      description: row.description || '',
      city: row.location?.city || 'Thành phố Huế',
      ward: row.location?.ward || row.location?.district || '',
      addressDetail: row.location?.addressDetail || '',
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : 16.4637,
      longitude: Number.isFinite(lng) && lng !== 0 ? lng : 107.5905,
      monthlyRent: Number(row.pricing?.monthlyRent ?? 3000000),
      electricityPrice: Number(row.pricing?.electricityPrice ?? 3500),
      waterPrice: Number(row.pricing?.waterPrice ?? 25000),
      area: Number(row.specs?.area ?? 25),
      maxOccupants: Math.max(1, Number(row.specs?.maxOccupants ?? 2)),
      totalRooms: total,
      availableRooms: avail,
      amenityIds: (row.amenityIds || [])
        .map((am) => (typeof am === 'object' ? am._id : am))
        .filter(Boolean),
      media: normalizeRentalMediaList(row.media || [], row.title),
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(INITIAL_FORM);
  }

  async function handleToggleVisibility(row) {
    const currentStatus = String(row.status || '').toUpperCase();
    const nextStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setSubmitting(true);
    try {
      await api.rentalRooms.update(row._id, { status: nextStatus });
      notify(nextStatus === 'INACTIVE' ? 'Đã tạm ẩn tin' : 'Đã gửi yêu cầu kích hoạt lại tin');
      reload();
    } catch (err) {
      notify(err.message || 'Không thể cập nhật trạng thái tin', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const totalRooms = Math.max(1, Number(form.totalRooms || 1));
      const availableRooms = Math.min(totalRooms, Math.max(0, Number(form.availableRooms ?? 0)));
      const maxOccupants = Math.max(1, Number(form.maxOccupants || 2));

      const cleanMedia = normalizeRentalMediaList(form.media, form.title.trim())
        .filter((m) => typeof m.url === 'string' && !m.url.startsWith('blob:'))
        .map((m) => ({
          ...(m._id ? { _id: m._id } : {}),
          url: m.url,
          publicId: m.publicId || '',
          type: m.type || (isRentalVideoMedia(m) ? 'video' : 'image'),
          caption: String(m.caption || form.title.trim() || '').trim(),
          isCover: Boolean(m.isCover),
          isVisible: m.isVisible !== false,
        }));

      const payload = {
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        location: {
          city: form.city.trim(),
          ward: form.ward.trim(),
          addressDetail: form.addressDetail.trim(),
          geo: {
            type: 'Point',
            coordinates: [Number(form.longitude || 107.5905), Number(form.latitude || 16.4637)],
          },
        },
        pricing: {
          monthlyRent: Number(form.monthlyRent),
          electricityPrice: Number(form.electricityPrice),
          waterPrice: Number(form.waterPrice),
        },
        specs: {
          area: Number(form.area),
          maxOccupants,
          totalRooms,
          availableRooms,
        },
        amenityIds: form.amenityIds,
        media: cleanMedia,
      };

      if (editingId) {
        await api.rentalRooms.update(editingId, payload);
        notify('Đã cập nhật bài đăng phòng trọ!');
      } else {
        await api.rentalRooms.create(payload);
        notify('Đã đăng phòng trọ mới, đang chờ Admin duyệt!');
      }
      closeForm();
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi lưu thông tin phòng trọ', true);
    } finally {
      setSubmitting(false);
    }
  }

  const columns = [
    {
      header: 'Phòng trọ / Căn hộ',
      render: (row) => {
        const mediaArr = Array.isArray(row.media) ? row.media : [];
        const visibleMedia = mediaArr.filter((m) => m.isVisible !== false);
        const coverObj =
          visibleMedia.find((m) => m.isCover) ||
          visibleMedia[0] ||
          mediaArr.find((m) => m.isCover) ||
          mediaArr[0];
        const coverUrl = getRentalMediaUrl(coverObj);
        const isCoverVideo = isRentalVideoMedia(coverObj);

        return (
          <div className="flex min-w-[260px] max-w-[350px] items-start gap-3">
            {coverUrl && (
              <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                {isCoverVideo ? (
                  <video
                    src={`${coverUrl}#t=1`}
                    poster={getRentalVideoPosterUrl(coverUrl) || undefined}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={coverUrl}
                    alt={coverObj?.caption || row.title}
                    className="h-full w-full object-cover"
                  />
                )}
                {isCoverVideo && (
                  <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-slate-950/80 px-1 py-0.5 text-[9px] font-bold text-white">
                    Video bìa
                  </span>
                )}
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="line-clamp-2 font-bold leading-snug text-slate-900">{row.title}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  <Home size={11} className="text-slate-500" />
                  {CATEGORY_LABEL_MAP[row.category] || row.category}
                </span>
                {row.specs?.area && (
                  <span className="rounded-md bg-slate-50 px-2 py-0.5 font-medium text-slate-600 ring-1 ring-inset ring-slate-200/70">
                    {row.specs.area} m²
                  </span>
                )}
                {mediaArr.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
                    <Eye size={11} /> {visibleMedia.length}/{mediaArr.length} media
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      header: 'Địa chỉ',
      render: (row) => {
        const street = row.location?.addressDetail;
        const area = [row.location?.ward || row.location?.district, row.location?.city]
          .filter(Boolean)
          .join(', ');
        return (
          <div className="min-w-[180px] max-w-[240px] space-y-0.5 text-xs">
            {street && (
              <div className="flex items-start gap-1 font-medium text-slate-800">
                <MapPin size={12} className="mt-0.5 shrink-0 text-teal-600" />
                <span className="line-clamp-1">{street}</span>
              </div>
            )}
            {area && <div className="pl-4 text-slate-500">{area}</div>}
          </div>
        );
      },
    },
    {
      header: 'Giá thuê & Điện nước',
      render: (row) => (
        <div className="whitespace-nowrap text-xs">
          <div className="text-sm font-bold text-teal-700">
            {formatVND(row.pricing?.monthlyRent)}
            <span className="text-[11px] font-normal text-slate-500">/tháng</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Điện: <b className="text-slate-700">{formatVND(row.pricing?.electricityPrice ?? 0)}</b> • Nước:{' '}
            <b className="text-slate-700">{formatVND(row.pricing?.waterPrice ?? 0)}</b>
          </div>
        </div>
      ),
    },
    {
      header: 'Số phòng & Khách',
      render: (row) => {
        const avail = Number(row.specs?.availableRooms ?? 0);
        const total = row.specs?.totalRooms;
        const maxGuests = Number(row.specs?.maxOccupants ?? 2);
        return (
          <div className="space-y-1 whitespace-nowrap">
            <span
              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${
                avail > 0
                  ? 'bg-teal-50/80 text-teal-800 ring-1 ring-inset ring-teal-200/70'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Trống {avail}
              {total ? ` / ${total}` : ''} phòng
            </span>
            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
              <Users size={11} className="text-teal-700" />
              <span>Tối đa {maxGuests} khách</span>
            </div>
          </div>
        );
      },
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const st = String(row.status || 'PENDING').toUpperCase();
        const info = RENTAL_STATUS_META[st] || {
          label: st,
          dot: 'bg-slate-400',
          cls: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
        };
        return (
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${info.cls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
            {info.label}
          </span>
        );
      },
    },
    {
      header: 'Thao tác',
      render: (row) => {
        const currentStatus = String(row.status || '').toUpperCase();
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <Button variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={() => openEditForm(row)}>
              <Pencil size={13} /> Sửa
            </Button>
            {currentStatus !== 'PENDING' && (
              <Button
                variant="secondary"
                disabled={submitting}
                className="px-2.5 py-1.5 text-xs"
                onClick={() => handleToggleVisibility(row)}
              >
                {currentStatus === 'ACTIVE' ? (
                  <>
                    <EyeOff size={13} /> Ẩn tin
                  </>
                ) : (
                  <>
                    <Eye size={13} /> Kích hoạt
                  </>
                )}
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filterTabs = [
    { key: 'ALL', label: 'Tất cả', count: counts.ALL },
    { key: 'PENDING', label: 'Chờ duyệt', count: counts.PENDING, highlight: counts.PENDING > 0 },
    { key: 'ACTIVE', label: 'Đang hiện', count: counts.ACTIVE },
    { key: 'INACTIVE', label: 'Đã ẩn', count: counts.INACTIVE },
  ];

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl ${
            toast.isError ? 'border-rose-500' : 'border-emerald-500'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    active
                      ? 'bg-white/20 text-white'
                      : tab.highlight
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-white text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-56">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm tên, địa chỉ..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-teal-600 focus:bg-white"
            />
          </div>
          <Button
            onClick={() => (showForm && !editingId ? closeForm() : openCreateForm())}
            className="h-9 justify-center text-xs"
          >
            <Plus size={15} /> Đăng phòng trọ
          </Button>
        </div>
      </div>

      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-teal-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {editingId ? 'Chỉnh sửa bài đăng phòng trọ / căn hộ' : 'Đăng tin phòng trọ / căn hộ mới'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Điền giá thuê, điện nước, số khách tối đa, số phòng, caption &amp; ảnh hiển thị.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">Tiêu đề tin đăng *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Loại hình chỗ ở *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              >
                {RENTAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label} ({c.value})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá thuê / tháng *</label>
              <input
                type="number"
                min="0"
                step="50000"
                required
                value={form.monthlyRent}
                onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá điện / kWh</label>
              <input
                type="number"
                min="0"
                step="100"
                value={form.electricityPrice}
                onChange={(e) => setForm({ ...form, electricityPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá nước</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={form.waterPrice}
                onChange={(e) => setForm({ ...form, waterPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Diện tích (m²) *</label>
              <input
                type="number"
                min="5"
                required
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-teal-900">Khách tối đa *</label>
              <input
                type="number"
                min="1"
                required
                value={form.maxOccupants}
                onChange={(e) => setForm({ ...form, maxOccupants: e.target.value })}
                className="w-full rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-sm font-bold text-teal-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tổng phòng *</label>
              <input
                type="number"
                min="1"
                required
                value={form.totalRooms}
                onChange={(e) => {
                  const nextTotal = Math.max(1, Number(e.target.value || 1));
                  setForm((prev) => ({
                    ...prev,
                    totalRooms: nextTotal,
                    availableRooms: Math.min(Number(prev.availableRooms || 0), nextTotal),
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phòng trống *</label>
              <input
                type="number"
                min="0"
                max={form.totalRooms || 999}
                required
                value={form.availableRooms}
                onChange={(e) => setForm({ ...form, availableRooms: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-teal-700"
              />
            </div>
          </div>

          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Mô tả nội thất sẵn có, giờ giấc tự do, tiền cọc..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />

          <LocationSelector
            city={form.city}
            ward={form.ward}
            addressDetail={form.addressDetail}
            latitude={form.latitude}
            longitude={form.longitude}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          />

          <div className="flex flex-wrap gap-2">
            {(data?.amenities || []).map((am) => {
              const checked = form.amenityIds.includes(am._id);
              return (
                <button
                  type="button"
                  key={am._id}
                  onClick={() =>
                    setForm({
                      ...form,
                      amenityIds: checked
                        ? form.amenityIds.filter((id) => id !== am._id)
                        : [...form.amenityIds, am._id],
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                    checked
                      ? 'border-teal-600 bg-teal-50 text-teal-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <AmenityIcon name={am.icon} size={14} />
                  <span>{am.name}</span>
                </button>
              );
            })}
          </div>

          <MediaUploader
            mediaList={form.media}
            onChange={(nextMedia) =>
              setForm((prev) => ({
                ...prev,
                media: normalizeRentalMediaList(nextMedia, prev.title),
              }))
            }
          />

          <RentalMediaEditor
            mediaList={form.media}
            label="Caption & chọn hiển thị cho phòng trọ"
            onChange={(nextMedia) => setForm((prev) => ({ ...prev, media: nextMedia }))}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeForm}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editingId ? 'Cập nhật bài đăng' : 'Lưu phòng trọ'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
          Đang tải danh sách phòng trọ...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredRooms} />
      )}
    </div>
  );
}
