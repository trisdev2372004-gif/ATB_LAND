import { Star } from 'lucide-react';
import {
  getRentalVideoPosterUrl,
  isRentalVideoMedia,
  normalizeRentalMediaList,
} from '../../lib/rentalRoomHelpers';

export default function RentalMediaEditor({
  mediaList = [],
  onChange,
  label = 'Caption & chọn hiển thị cho phòng trọ',
}) {
  const items = normalizeRentalMediaList(mediaList);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-400">
        Tải hoặc thêm ảnh / video ở khung phía trên để nhập <b>caption</b> và chọn mục hiển thị.
      </div>
    );
  }

  const visibleCount = items.filter((x) => x.isVisible !== false).length;

  function setAllVisibility(visible) {
    onChange(
      items.map((item, idx) => ({
        ...item,
        isVisible: visible,
        isCover: visible ? item.isCover || idx === 0 : false,
      }))
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-slate-800">{label}</div>
          <div className="text-[11px] text-slate-500">
            Đang chọn hiển thị <b>{visibleCount}/{items.length}</b> mục • Nhập chú thích cho từng ảnh / video
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAllVisibility(true)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
          >
            Chọn tất cả
          </button>
          <button
            type="button"
            onClick={() => setAllVisibility(false)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
          >
            Bỏ chọn tất cả
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {items.map((item, idx) => {
          const isShown = item.isVisible !== false;
          const isVideo = isRentalVideoMedia(item);

          return (
            <div
              key={`${item.url}-${item._id || idx}`}
              className={`flex items-start gap-3 rounded-xl border p-2.5 transition ${
                isShown
                  ? 'border-teal-200 bg-white shadow-2xs'
                  : 'border-slate-200/80 bg-slate-100/70 opacity-70'
              }`}
            >
              {isVideo ? (
                <video
                  src={`${item.url}#t=1`}
                  poster={getRentalVideoPosterUrl(item.url) || undefined}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 bg-slate-950 object-cover"
                />
              ) : (
                <img
                  src={item.url}
                  alt={item.caption || `Media ${idx + 1}`}
                  className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={isShown}
                      onChange={() =>
                        onChange(
                          items.map((it, i) => {
                            if (i !== idx) return it;
                            const nextVisible = it.isVisible === false;
                            return { ...it, isVisible: nextVisible, isCover: nextVisible ? it.isCover : false };
                          })
                        )
                      }
                      className="h-3.5 w-3.5 rounded accent-teal-700"
                    />
                    <span>Hiển thị {isVideo ? 'video' : 'ảnh'}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        items.map((it, i) => ({
                          ...it,
                          isVisible: i === idx ? true : it.isVisible,
                          isCover: i === idx,
                        }))
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                      item.isCover
                        ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                        : 'bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                    }`}
                  >
                    <Star size={10} className={item.isCover ? 'fill-current' : ''} />
                    <span>{item.isCover ? 'Ảnh bìa' : 'Đặt bìa'}</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={item.caption || ''}
                  onChange={(e) =>
                    onChange(items.map((it, i) => (i === idx ? { ...it, caption: e.target.value } : it)))
                  }
                  placeholder="Nhập caption cho ảnh / video..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-teal-600"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}