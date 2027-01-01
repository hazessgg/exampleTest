import { NavLink } from 'react-router-dom';
import { Toaster } from './ui';

const TEACHER_NAV = [['/', 'Tổng quan'], ['/classes', 'Lớp học'], ['/courses', 'Khóa học'], ['/question-bank', 'Ngân hàng câu hỏi']];
const STUDENT_NAV = [['/', 'Bài của tôi'], ['/courses', 'Khóa học'], ['/learning', 'Học & ôn tập']];
const ADMIN_NAV = [['/', 'Tổng quan'], ['/users', 'Tài khoản']];

const linkCls = ({ isActive }) =>
  `rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`;

export default function Layout({ user, onLogout, children }) {
  const nav = user.role === 'admin' ? ADMIN_NAV : user.role === 'teacher' ? TEACHER_NAV : STUDENT_NAV;
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-slate-950 px-5 py-6 md:flex">
        <div className="mb-10 flex items-center gap-3 px-2">
          <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5">
            <img src="/assets/branding/school-logo.png" alt="Khu vực logo chính thức trường" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight text-white">THPT Nguyễn Bỉnh Khiêm</div>
            <div className="mt-1 text-xs text-slate-400">Nhơn Trạch – Đồng Nai</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {nav.map(([to, label]) => <NavLink key={to} to={to} end className={linkCls}>{label}</NavLink>)}
        </nav>
        <div className="mt-auto rounded-xl bg-white/5 p-3">
          <div className="truncate text-sm font-semibold text-white">{user.name}</div>
          <div className="text-xs text-slate-500">{user.role === 'admin' ? 'Quản trị viên' : user.role === 'teacher' ? 'Giáo viên' : 'Học sinh'}</div>
          <button onClick={onLogout} className="mt-2 text-xs text-slate-400 hover:text-white">Đăng xuất</button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center gap-2 overflow-x-auto bg-slate-950 px-4 py-3 md:hidden">
        <img src="/assets/branding/school-logo.png" alt="Logo trường" className="mr-1 h-9 w-9 rounded-lg bg-white object-contain p-1" />
        <span className="mr-2 max-w-44 truncate whitespace-nowrap text-sm font-bold text-white">THPT Nguyễn Bỉnh Khiêm</span>
        {nav.map(([to, label]) => <NavLink key={to} to={to} end className={linkCls}>{label}</NavLink>)}
        <button onClick={onLogout} className="ml-auto whitespace-nowrap text-xs text-slate-400">Đăng xuất</button>
      </header>

      <main className="md:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">{children}</div>
      </main>
      <Toaster />
    </div>
  );
}
