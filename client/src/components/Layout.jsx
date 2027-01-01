import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, ChevronDown, ClipboardCheck, GraduationCap, LayoutDashboard, Library, Menu, Moon, Search, Sun, Users, X } from 'lucide-react';
import { Toaster } from './ui';

const TEACHER_NAV = [['/', LayoutDashboard, 'Tổng quan'], ['/classes', Users, 'Lớp học'], ['/courses', Library, 'Kho học liệu'], ['/exams', ClipboardCheck, 'Đề thi'], ['/question-bank', BookOpen, 'Ngân hàng câu hỏi']];
const STUDENT_NAV = [['/', LayoutDashboard, 'Tổng quan'], ['/classes', Users, 'Lớp học của tôi'], ['/courses', Library, 'Kho học liệu'], ['/learning', GraduationCap, 'Học & ôn tập'], ['/attempts', ClipboardCheck, 'Lịch sử làm bài']];
const ADMIN_NAV = [['/', LayoutDashboard, 'Tổng quan'], ['/users', Users, 'Tài khoản']];

const linkCls = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`;

export default function Layout({ user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('nbk-theme') === 'dark');
  const [query, setQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const navTo = useNavigate();
  const searchRef = useRef(null);
  const nav = user.role === 'admin' ? ADMIN_NAV : user.role === 'teacher' ? TEACHER_NAV : STUDENT_NAV;
  const currentLabel = nav.find(([to]) => location.pathname === to)?.[2] || 'NBK Learning Portal';
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('nbk-theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLower === 'k') {
        e.prevent.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const submitSearch = e => {
    e.prevent.preventDefault();
    if (query.trim()) navTo('/search?q=' + encodeURIComponent(query.trim()));
  };
  return (
    <div className={`min-h-screen bg-[#f4f7fb] ${dark ? 'dark-shell' : ''}`}>
      {open && <button aria-label="Đóng menu" className="fixed inset-0 z-40 bg-navy-950/55 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-navy-800 px-5 py-6 shadow-elevated transition-transform md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="mb-8 flex items-center gap-3 px-1">
          <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-2">
            <img src="/assets/branding/school/doantruong.jfif" alt="Logo/nhận diện đoàn trường" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="font-heading text-sm font-bold leading-tight text-white">THPT NGUYỄN BỈNH KHIÊM</div>
            <div className="mt-1 text-[11px] uppercase tracking-wider text-blue-200">Nhơn Trạch – Đồng Nai</div>
          </div>
          <button className="ml-auto text-white md:hidden" onClick={() => setOpen(false)} aria-label="Đóng menu"><X size={20} /></button>
        </div>
        <div className="mb-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-500">NBK Learning Portal</div>
          <div className="mt-1 text-xs text-slate-300">Tri thức – Bản lĩnh – Tương lai</div>
        </div>
        <nav className="flex flex-col gap-1.5">
          {nav.map(([to, Icon, label]) => <NavLink key={to} to={to} end className={linkCls} onClick={() => setOpen(false)}>{({ isActive }) => <><Icon size={19} className={isActive ? 'text-brand-600' : ''} /><span>{label}</span></>}</NavLink>)}
        </nav>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-gold-500 font-bold text-navy-800">{user.name?.charAt(0)?.toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-white">{user.name}</div>
              <div className="text-xs text-slate-400">{user.role === 'admin' ? 'Quản trị viên' : user.role === 'teacher' ? 'Giáo viên' : 'Học sinh'}</div>
            </div>
            <ChevronDown size={16} className="text-slate-400" />
          </div>
          <button onClick={onLogout} className="mt-3 w-full rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white">Đăng xuất</button>
        </div>
      </aside>

      <div className="md:pl-[280px]">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto flex max-w-[1500px] items-center gap-3">
            <button className="rounded-xl p-2 text-navy-800 hover:bg-slate-100 md:hidden" onClick={() => setOpen(true)} aria-label="Mở menu"><Menu size={22} /></button>
            <div className="hidden sm:block">
              <div className="text-xs font-semibold uppercase tracking-wider text-gold-600">NBK Learning Portal</div>
              <div className="text-sm font-bold text-navy-800">{currentLabel}</div>
            </div>
            <form onSubmit={submitSearch} className="ml-auto hidden max-w-md flex-1 sm:block">
              <label className="relative block">
                <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-16 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" placeholder="Tìm lớp, đề thi, tài liệu..." />
                <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400">Ctrl K</kbd>
              </label>
            </form>
            <button
              onClick={() => setDark(v => !v)}
              className="rounded-xl border border-slate-200 p-2.5 text-navy-800 hover:bg-slate-50"
              aria-label={dark ? 'Bật chế độ sáng' : 'Bật chế độ tối'}
              aria-pressed={dark}
              title={dark ? 'Chế độ sáng' : 'Chế độ tối'}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <div className="relative">
              <button onClick={() => setNotificationsOpen(v => !v)} className="relative rounded-xl border border-slate-200 p-2.5 text-navy-800 hover:bg-slate-50" aria-label="Thông báo"><Bell size={19} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-gold-500" /></button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-elevated">
                  <div className="flex items-center justify-between px-1 py-1"><b className="text-navy-800">Thông báo</b><NavLink to="/notifications" onClick={() => setNotificationsOpen(false)} className="text-xs font-semibold text-brand-600">Xem tất cả</NavLink></div>
                  <div className="mt-2 rounded-xl bg-brand-50 p-3 text-sm text-navy-800">Các thông báo mới sẽ xuất hiện tại đây khi có bài thi, bài tập hoặc kết quả được công bố.</div>
                </div>
              )}
            </div>
            <div className="relative">
              <button onClick={() => setProfileOpen(v => !v)} className="flex items-center gap-2" aria-label="Tài khoản">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-navy-800 text-sm font-bold text-white">{user.name?.charAt(0)?.toUpperCase()}</div>
              <span className="hidden text-sm font-semibold text-navy-800 lg:block">{user.name}</span>
              </button>
              {profileOpen && <div className="absolute right-0 top-12 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-elevated"><NavLink to="/profile" onClick={() => setProfileOpen(false)} className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Hồ sơ cá nhân</NavLink><button onClick={onLogout} className="w-full rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50">Đăng xuất</button></div>}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
