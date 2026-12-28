export const RENTAL_CATEGORIES = [
  { value: 'BOARDING_ROOM', label: 'Phòng trọ' },
  { value: 'STUDIO', label: 'Căn hộ Studio' },
  { value: 'MINI_APARTMENT', label: 'Căn hộ mini' },
  { value: 'WHOLE_HOUSE', label: 'Nhà nguyên căn' },
  { value: 'SLEEPBOX', label: 'Sleepbox' },
];

export const CATEGORY_LABEL_MAP = Object.fromEntries(
  RENTAL_CATEGORIES.map((c) => [c.value, c.label])
);

export const RENTAL_STATUS_META = {
  PENDING: {
    label: 'Chờ duyệt',
    dot: 'bg-amber-500',
    cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
  },
  ACTIVE: {
    label: 'Đang hiện',
    dot: 'bg-emerald-500',
    cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  },
  OCCUPIED: {
    label: 'Hết phòng',
    dot: 'bg-sky-500',
    cls: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
  },
  INACTIVE: {
    label: 'Đã ẩn',
    dot: 'bg-slate-400',
    cls: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
  },
  REJECTED: {
    label: 'Từ chối',
    dot: 'bg-rose-500',
    cls: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
  },
};

export function getRentalMediaUrl(rawMedia) {
  if (!rawMedia) return '';
  if (typeof rawMedia === 'string') return rawMedia.trim();
  return String(rawMedia.url || rawMedia.secure_url || rawMedia.path || '').trim();
}

export function isRentalVideoMedia(itemOrUrl = '') {
  if (typeof itemOrUrl === 'object' && itemOrUrl !== null) {
    if (itemOrUrl.type === 'video' || itemOrUrl.resource_type === 'video') return true;
    return isRentalVideoMedia(getRentalMediaUrl(itemOrUrl));
  }
  const url = String(itemOrUrl || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

export function getRentalVideoPosterUrl(url = '') {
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

export function normalizeRentalMediaList(rawMedia = [], fallbackTitle = '') {
  if (!Array.isArray(rawMedia)) return [];
  const normalized = rawMedia
    .map((m) => {
      const url = getRentalMediaUrl(m);
      if (!url) return null;
      const type =
        typeof m === 'object' && m !== null
          ? m.type || (isRentalVideoMedia(url) ? 'video' : 'image')
          : isRentalVideoMedia(url)
            ? 'video'
            : 'image';

      if (typeof m === 'string') {
        return { url, publicId: '', type, caption: fallbackTitle, isCover: false, isVisible: true };
      }
      return {
        ...m,
        url,
        publicId: m.publicId || '',
        type,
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