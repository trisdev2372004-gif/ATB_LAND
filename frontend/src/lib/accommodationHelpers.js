import { api } from '../api';

export const CHECK_IN_OPTIONS = [
  { value: 'RECEPTION_24_7', label: 'Sảnh lễ tân 24/7' },
  { value: 'SELF_CHECKIN', label: 'Tự check-in' },
  { value: 'CONTACT_HOST', label: 'Liên hệ chủ nhà' },
  { value: 'EXPRESS_CHECKIN', label: 'Check-in nhanh' },
];

export const CHECK_IN_LABELS = {
  RECEPTION_24_7: 'Lễ tân 24/7',
  SELF_CHECKIN: 'Tự check-in',
  CONTACT_HOST: 'Liên hệ chủ nhà',
  EXPRESS_CHECKIN: 'Check-in nhanh',
};

export const ROOM_TYPES = [
  'STANDARD',
  'SUPERIOR',
  'DELUXE',
  'EXECUTIVE',
  'SUITE',
  'VILLA',
  'BUNGALOW',
];

export function resolveEffectiveGuests(roomTypeObj, unitObj = null) {
  const baseAdults = Number(roomTypeObj?.maxAdults ?? 2);
  const baseChildren = Number(roomTypeObj?.maxChildren ?? 1);
  const baseTotal = Number(roomTypeObj?.maxGuests ?? baseAdults + baseChildren);

  if (!unitObj) return Math.max(1, baseTotal);
  if (unitObj.maxGuests !== '' && unitObj.maxGuests !== null && unitObj.maxGuests !== undefined) {
    return Math.max(1, Number(unitObj.maxGuests));
  }
  const uAdults =
    unitObj.maxAdults !== '' && unitObj.maxAdults !== null && unitObj.maxAdults !== undefined
      ? Number(unitObj.maxAdults)
      : baseAdults;
  const uChildren =
    unitObj.maxChildren !== '' && unitObj.maxChildren !== null && unitObj.maxChildren !== undefined
      ? Number(unitObj.maxChildren)
      : baseChildren;
  return Math.max(1, uAdults + uChildren);
}

export const createEmptyUnitDraft = (index = 1, defaultPrice = 500000) => ({
  id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  roomNumber: `P.${200 + index}`,
  floor: 2,
  maxAdults: '',
  maxChildren: '',
  maxGuests: '',
  packageName: 'Theo Ngày',
  bookingMode: 'DAILY',
  baseHours: 2,
  price: defaultPrice,
  extraHourPrice: 50000,
  overnightStartTime: '19:00',
  overnightEndTime: '12:00',
  minDays: 1,
  includedServices: 'Wifi miễn phí, Nước suối',
});

export const createEmptyRoomTypeDraft = (index = 1, defaultPrice = 500000) => ({
  id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: index === 1 ? 'Deluxe Tiêu Chuẩn' : '',
  roomCode: '',
  roomType: 'DELUXE',
  area: 30,
  maxAdults: 2,
  maxChildren: 1,
  maxGuests: 3,
  bedType: '1 Giường đôi King',
  amenityIds: [],
  media: [],
  units: [createEmptyUnitDraft(1, defaultPrice)],
});

export function getVideoPosterUrl(url = '') {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (clean.includes('/video/upload/')) {
    const [base, query] = clean.split('?');
    const withFrame = base.replace('/video/upload/', '/video/upload/so_1/');
    const asJpg = /\.(mp4|mov|webm|mkv|avi)$/i.test(withFrame)
      ? withFrame.replace(/\.(mp4|mov|webm|mkv|avi)$/i, '.jpg')
      : `${withFrame}.jpg`;
    return query ? `${asJpg}?${query}` : asJpg;
  }
  return '';
}

export function normalizeMediaList(rawMedia = [], fallbackTitle = '') {
  if (!Array.isArray(rawMedia)) return [];
  const normalized = rawMedia
    .map((m) => {
      if (!m) return null;
      if (typeof m === 'string') {
        return { url: m, caption: fallbackTitle, isCover: false, isVisible: true };
      }
      if (!m.url) return null;
      return {
        ...m,
        url: m.url,
        caption: typeof m.caption === 'string' ? m.caption : '',
        isCover: Boolean(m.isCover),
        isVisible: m.isVisible === false ? false : true,
      };
    })
    .filter(Boolean);

  if (normalized.length > 0 && !normalized.some((x) => x.isCover)) {
    normalized[0].isCover = true;
  }
  return normalized;
}

export function isVideoMedia(itemOrUrl = '') {
  if (typeof itemOrUrl === 'object' && itemOrUrl !== null) {
    if (itemOrUrl.type === 'video') return true;
    return isVideoMedia(itemOrUrl.url || '');
  }
  const url = String(itemOrUrl || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

export function buildComboPayload(raw) {
  const mode = String(raw.bookingMode || 'DAILY').toUpperCase();
  const baseHours = Math.max(1, Number(raw.baseHours || 2));
  return {
    name: String(raw.name || '').trim(),
    bookingMode: mode,
    baseHours: mode === 'HOURLY' ? baseHours : 2,
    minHours: mode === 'HOURLY' ? baseHours : 2,
    price: Math.max(0, Number(raw.price || 0)),
    extraHourPrice: mode === 'HOURLY' ? Math.max(0, Number(raw.extraHourPrice || 0)) : 0,
    overnightStartTime: raw.overnightStartTime || '19:00',
    overnightEndTime: raw.overnightEndTime || '12:00',
    minDays: mode === 'DAILY' ? Math.max(1, Number(raw.minDays || 1)) : 1,
    includedServices: String(raw.includedServices || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

export async function deleteRoomTypeRequest(roomTypeId) {
  if (typeof api.roomTypes.remove === 'function') return api.roomTypes.remove(roomTypeId);
  if (typeof api.roomTypes.delete === 'function') return api.roomTypes.delete(roomTypeId);
  throw new Error('API xóa hạng phòng chưa được cấu hình');
}

export async function updateRatePackageRequest(roomTypeId, unitId, packageId, payload) {
  if (typeof api.roomTypes.updateRatePackage === 'function') {
    return api.roomTypes.updateRatePackage(roomTypeId, unitId, packageId, payload);
  }
  if (typeof api.roomTypes.updatePackage === 'function') {
    return api.roomTypes.updatePackage(roomTypeId, unitId, packageId, payload);
  }
  throw new Error('API sửa gói giá chưa được cấu hình');
}

export async function deleteRatePackageRequest(roomTypeId, unitId, packageId) {
  if (typeof api.roomTypes.removeRatePackage === 'function') {
    return api.roomTypes.removeRatePackage(roomTypeId, unitId, packageId);
  }
  if (typeof api.roomTypes.deleteRatePackage === 'function') {
    return api.roomTypes.deleteRatePackage(roomTypeId, unitId, packageId);
  }
  if (typeof api.roomTypes.removePackage === 'function') {
    return api.roomTypes.removePackage(roomTypeId, unitId, packageId);
  }
  throw new Error('API xóa gói giá chưa được cấu hình');
}