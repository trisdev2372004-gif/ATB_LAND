import { Link } from 'react-router-dom';
import logoAtbLand from '../../assets/logo-atb-land.png';

const QUICK_LINKS = [
  { label: 'Tìm phòng trọ', href: '#danh-sach-rental-rooms' },
  { label: 'Thành phố nổi bật', href: '#thanh-pho-noi-bat' },
  { label: 'Khách sạn & Resort', href: '#danh-sach-ks-resort' },
];

const LEGAL_LINKS = [
  { label: 'Quy chế hoạt động sàn giao dịch', href: '#cam-ket-phap-ly' },
  { label: 'Chính sách bảo vệ dữ liệu cá nhân', href: '#cam-ket-phap-ly' },
  { label: 'Điều khoản đặt lịch xem phòng', href: '#cam-ket-phap-ly' },
  { label: 'Cơ chế giải quyết khiếu nại', href: '#cam-ket-phap-ly' },
];

export default function Footer({ onOpenPostGuide }) {
  const currentYear = new Date().getFullYear();

  const handlePostRoomGuide = () => {
    if (typeof onOpenPostGuide === 'function') {
      onOpenPostGuide();
    }
  };

  return (
    <footer className="border-t border-slate-800 bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Thương hiệu */}
          <div className="space-y-3 text-center sm:text-left">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2.5 sm:justify-start"
            >
              <img
                src={logoAtbLand}
                alt="Logo ATB LAND"
                className="h-auto w-28 object-contain transition sm:w-32"
              />
            </Link>
            <p className="mx-auto max-w-sm text-xs leading-relaxed text-slate-400 sm:mx-0 sm:text-sm">
              Nền tảng kết nối tìm kiếm phòng trọ, căn hộ dịch vụ và chung cư mini chính chủ, hỗ trợ
              xem bộ sưu tập ảnh thực tế và đặt lịch hẹn xem phòng minh bạch.
            </p>
          </div>

          {/* Liên kết nhanh */}
          <div className="border-t border-slate-800/80 pt-5 sm:border-t-0 sm:pt-0">
            <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-white">
              Liên kết nhanh
            </h4>
            <ul className="space-y-1 text-sm text-slate-400">
              {QUICK_LINKS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="inline-flex min-h-[36px] items-center transition hover:text-white"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={handlePostRoomGuide}
                  className="inline-flex min-h-[36px] w-full items-center text-left transition hover:text-white"
                >
                  Đăng tin cho thuê
                </button>
              </li>
            </ul>
          </div>

          {/* Pháp lý & Quy chế */}
          <div className="border-t border-slate-800/80 pt-5 sm:border-t-0 sm:pt-0">
            <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-white">
              Quy chế &amp; Pháp lý
            </h4>
            <ul className="space-y-1 text-sm text-slate-400">
              {LEGAL_LINKS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="inline-flex min-h-[36px] items-center transition hover:text-white"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Liên hệ */}
          <div className="border-t border-slate-800/80 pt-5 sm:border-t-0 sm:pt-0">
            <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-white">
              Hỗ trợ ATB LAND
            </h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li className="flex flex-wrap gap-x-1.5">
                <span>Email:</span>
                <a
                  href="mailto:hotro@atbland.vn"
                  className="font-medium text-slate-200 transition hover:text-teal-400"
                >
                  hotro@atbland.vn
                </a>
              </li>
              <li className="flex flex-wrap gap-x-1.5">
                <span>Hotline:</span>
                <a
                  href="tel:19006868"
                  className="font-medium text-slate-200 transition hover:text-teal-400"
                >
                  1900 6868
                </a>
                <span className="text-xs text-slate-500">(08:00 - 21:00)</span>
              </li>
              <li>
                Văn phòng: <span className="text-slate-200">Việt Nam</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2.5 border-t border-slate-800 pt-5 text-center text-xs text-slate-500 sm:mt-10 sm:flex-row sm:pt-6 sm:text-left">
          <p>© {currentYear} ATB LAND. Bản demo giao diện &amp; luồng tương tác.</p>
          <p>Tuân thủ quy định TMĐT &amp; bảo vệ dữ liệu cá nhân tại Việt Nam.</p>
        </div>
      </div>
    </footer>
  );
}