import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { api, session } from '../api';
import { Btn, Card, action, field } from '../components/ui';

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'student', teacherCode: '', adminCode: '' });
  const [showPassword, setShowPassword] = useState(false);
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = () =>
    action(async () => {
      const d = await api(mode === 'login' ? '/login' : '/register', { method: 'POST', body: form });
      session.set(d);
      onAuth(d.user);
    });

  return (
    <main className="min-h-screen bg-navy-950">
      <section className="school-hero-photo min-h-[42vh] px-4 pb-36 pt-8 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="school-brand-mark grid h-16 w-16 place-items-center overflow-hidden rounded-2xl p-2">
              <img src="/assets/branding/school-logo.png" alt="Khu vực logo chính thức Trường THPT Nguyễn Bỉnh Khiêm" className="h-full w-full object-contain" />
              <span className="sr-only">Chờ file logo chính thức của nhà trường</span>
            </div>
            <div>
              <div className="text-sm font-bold uppercase tracking-wide sm:text-base">Trường THPT Nguyễn Bỉnh Khiêm</div>
              <div className="text-xs text-blue-100">Nhơn Trạch – Đồng Nai</div>
            </div>
          </div>
          <span className="hidden rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold backdrop-blur sm:inline">
            Cổng học tập trực tuyến
          </span>
        </div>
        <div className="mx-auto mt-12 max-w-6xl sm:mt-16">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.28em] text-blue-200">Nền tảng học tập và ôn luyện trực tuyến</p>
          <h1 className="max-w-4xl text-3xl font-bold leading-tight sm:text-5xl">
            TRƯỜNG THPT NGUYỄN BỈNH KHIÊM
            <span className="mt-2 block text-xl font-medium text-blue-100 sm:text-2xl">Nhơn Trạch – Đồng Nai</span>
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">“Tri thức hôm nay – Kiến tạo tương lai”</p>
        </div>
      </section>
      <div className="pointer-events-none absolute right-6 top-6 hidden h-28 w-28 overflow-hidden rounded-3xl border border-white/20 shadow-elevated lg:block">
        <img src="/assets/branding/school/doantruong.jfif" alt="Hoạt động đoàn trường" className="h-full w-full object-cover" />
      </div>
      <div className="-mt-28 grid min-h-[28vh] place-items-start px-4 pb-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
        <Card className="p-6 sm:p-7">
          <div className="mb-5">
            <div className="text-lg font-bold text-slate-900">{mode === 'login' ? 'Đăng nhập hệ thống' : 'Tạo tài khoản'}</div>
            <div className="mt-1 text-sm text-slate-500">Cổng học tập chính thức của nhà trường</div>
          </div>
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {[['login', 'Đăng nhập'], ['register', 'Đăng ký']].map(([k, l]) => (
              <button key={k} onClick={() => setMode(k)} className={`rounded-lg py-2 transition ${mode === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
                {l}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {mode === 'register' && <label className="relative block"><UserRound size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${field} pl-11`} placeholder="Họ và tên" value={form.name} onChange={set('name')} /></label>}
            <label className="relative block">
              <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${field} pl-11`} type="email" placeholder="Email" value={form.email} onChange={set('email')} />
            </label>
            <label className="relative block">
              <LockKeyhole size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${field} pl-11 pr-11`} type={showPassword ? 'text' : 'password'} placeholder="Mật khẩu (≥ 6 ký tự)" value={form.password} onChange={set('password')} onKeyDown={e => e.key === 'Enter' && submit()} />
              <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-800" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </label>
            {mode === 'register' && (
              <>
                <select className={field} value={form.role} onChange={set('role')}>
                  <option value="student">Tôi là học sinh</option>
                  <option value="teacher">Tôi là giáo viên</option>
                  <option value="admin">Tôi là quản trị viên</option>
                </select>
                {form.role === 'teacher' && <input className={field} placeholder="Mã giáo viên" value={form.teacherCode} onChange={set('teacherCode')} />}
                {form.role === 'admin' && <input className={field} placeholder="Mã quản trị" value={form.adminCode} onChange={set('adminCode')} />}
              </>
            )}
            <Btn className="w-full" onClick={submit}>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</Btn>
          </div>
        </Card>
        <div className="mt-5 text-center text-xs text-blue-100">
          Trường THPT Nguyễn Bỉnh Khiêm · Nhơn Trạch · Đồng Nai
        </div>
        </div>
      </div>
    </main>
  );
}
