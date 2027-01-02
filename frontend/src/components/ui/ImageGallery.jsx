import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';

function isVideoMedia(item) {
  if (item?.type === 'video') return true;
  const url = String(item?.url || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

/* Dải ảnh nhỏ, dùng cho cả trang và chế độ phóng to */
function Thumbnails({ items, activeIndex, onSelect, fallbackImage, dark = false }) {
  const stripRef = useRef(null);

  // Cuộn ngang để ảnh đang chọn luôn nằm trong tầm nhìn (không làm cuộn cả trang)
  useEffect(() => {
    const strip = stripRef.current;
    const thumb = strip?.children[activeIndex];
    if (!thumb) return;
    strip.scrollTo({
      left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2,
      behavior: 'smooth',
    });
  }, [activeIndex]);

  return (
    <div
      ref={stripRef}
      className={`relative flex gap-2 overflow-x-auto ${
        dark
          ? 'shrink-0 border-t border-white/10 bg-black/60 px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3'
          : 'p-0.5'
      }`}
    >
      {items.map((item, idx) => (
        <button
          key={`${item.url}-${idx}`}
          type="button"
          onClick={() => onSelect(idx)}
          aria-label={`Xem ảnh ${idx + 1}`}
          aria-current={idx === activeIndex}
          className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition sm:h-16 sm:w-24 ${
            dark ? 'first:ml-auto last:mr-auto' : ''
          } ${
            idx === activeIndex
              ? dark ? 'border-teal-400' : 'border-teal-600'
              : 'border-transparent opacity-60 hover:opacity-100'
          }`}
        >
          {isVideoMedia(item) ? (
            <video src={item.url} muted playsInline preload="metadata" className="h-full w-full bg-slate-950 object-cover" />
          ) : (
            <img src={item.url || fallbackImage} alt="" className="h-full w-full object-cover" />
          )}
        </button>
      ))}
    </div>
  );
}

export default function ImageGallery({ items = [], title = '', fallbackImage = '' }) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const total = items.length;
  const safeIndex = Math.max(0, Math.min(index, total - 1));
  const current = items[safeIndex];

  // Chỉ hiện chú thích do chủ nhà nhập, bỏ nhãn tự sinh kiểu "Tên phòng (1)"
  const caption =
    current?.label && current.label !== title && current.label !== `${title} (${safeIndex + 1})`
      ? current.label
      : '';

  function select(nextIndex) {
    setIndex((nextIndex + total) % total);
    setZoomed(false);
  }

  function closeLightbox() {
    setLightboxOpen(false);
    setZoomed(false);
  }

  useEffect(() => {
    if (!lightboxOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setZoomed(false);
      } else if (total > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const step = e.key === 'ArrowLeft' ? -1 : 1;
        setIndex((i) => (i + step + total) % total);
        setZoomed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxOpen, total]);

  if (!current) return null;

  const arrowClass =
    'absolute top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md transition hover:bg-white sm:h-10 sm:w-10';
  const lightboxArrowClass =
    'fixed top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-900/85 text-white shadow-lg transition hover:bg-teal-600 sm:h-11 sm:w-11';
  const toolClass =
    'inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20';

  return (
    <div className="min-w-0 space-y-2.5">
      {/* Ảnh lớn */}
      <div
        role="button"
        tabIndex={0}
        title="Bấm để xem ảnh phóng to"
        onClick={() => setLightboxOpen(true)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setLightboxOpen(true);
          }
        }}
        className="group relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:aspect-[16/9]"
      >
        {isVideoMedia(current) ? (
          !lightboxOpen && (
            <video
              key={current.url}
              src={current.url}
              controls
              playsInline
              preload="metadata"
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full bg-slate-950 object-contain"
            />
          )
        ) : (
          <img
            src={current.url || fallbackImage}
            alt={current.label || title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-bold text-white shadow-md backdrop-blur-xs transition hover:bg-teal-700 sm:right-3 sm:top-3"
        >
          <ZoomIn size={14} />
          <span>Phóng to</span>
        </button>

        {total > 1 && (
          <>
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={(e) => {
                e.stopPropagation();
                select(safeIndex - 1);
              }}
              className={`${arrowClass} left-2 sm:left-3`}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              aria-label="Ảnh tiếp theo"
              onClick={(e) => {
                e.stopPropagation();
                select(safeIndex + 1);
              }}
              className={`${arrowClass} right-2 sm:right-3`}
            >
              <ChevronRight size={19} />
            </button>
          </>
        )}
      </div>

      {/* Tên ảnh, nằm ngay dưới ảnh lớn */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm font-semibold text-slate-700">{caption}</div>
        <span className="shrink-0 text-xs font-semibold text-slate-500">
          {safeIndex + 1}/{total}
        </span>
      </div>

      {/* Ảnh nhỏ */}
      {total > 1 && (
        <Thumbnails items={items} activeIndex={safeIndex} onSelect={select} fallbackImage={fallbackImage} />
      )}

      {/* Chế độ phóng to */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={closeLightbox}
          className="fixed inset-0 z-50 !mt-0 flex flex-col bg-slate-950/90 text-white backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex shrink-0 items-center justify-end gap-2 border-b border-white/10 px-3 py-2.5 sm:px-6 sm:py-3"
          >
            <button type="button" onClick={() => setZoomed((z) => !z)} className={toolClass}>
              {zoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
              <span className="hidden sm:inline">{zoomed ? 'Thu nhỏ' : 'Phóng to'}</span>
            </button>
            <button type="button" onClick={closeLightbox} aria-label="Đóng xem ảnh" className={toolClass}>
              <X size={16} />
              <span className="hidden sm:inline">Đóng</span>
            </button>
          </div>

          <div className="relative flex min-h-0 flex-1 overflow-auto p-3 sm:p-8">
            {total > 1 && (
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={(e) => {
                  e.stopPropagation();
                  select(safeIndex - 1);
                }}
                className={`${lightboxArrowClass} left-2 sm:left-6`}
              >
                <ChevronLeft size={22} />
              </button>
            )}

            {isVideoMedia(current) ? (
              <video
                key={current.url}
                src={current.url}
                controls
                autoPlay
                playsInline
                onClick={(e) => e.stopPropagation()}
                className="m-auto max-h-[60vh] max-w-[94vw] rounded-xl bg-black shadow-2xl"
              />
            ) : (
              <img
                src={current.url || fallbackImage}
                alt={current.label || title}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomed((z) => !z);
                }}
                className={`m-auto select-none rounded-xl object-contain shadow-2xl transition-transform duration-300 ${
                  zoomed
                    ? 'max-h-none max-w-none scale-125 cursor-zoom-out sm:scale-150'
                    : 'max-h-[60vh] max-w-[94vw] cursor-zoom-in'
                }`}
              />
            )}

            {total > 1 && (
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={(e) => {
                  e.stopPropagation();
                  select(safeIndex + 1);
                }}
                className={`${lightboxArrowClass} right-2 sm:right-6`}
              >
                <ChevronRight size={22} />
              </button>
            )}
          </div>

          {/* Tên ảnh nằm dưới ảnh */}
          <div onClick={(e) => e.stopPropagation()} className="shrink-0 px-3 py-2 text-center">
            {caption && <div className="truncate text-sm font-bold">{caption}</div>}
            <div className="text-xs text-slate-400">
              {safeIndex + 1} / {total}
            </div>
          </div>

          {total > 1 && (
            <div onClick={(e) => e.stopPropagation()} className="min-w-0 shrink-0">
              <Thumbnails items={items} activeIndex={safeIndex} onSelect={select} fallbackImage={fallbackImage} dark />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
