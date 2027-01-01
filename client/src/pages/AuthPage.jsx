import { useState } from 'react';
import { api, session } from '../api';
import { Btn, Card, action, field } from '../components/ui';

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'student', teacherCode: '', adminCode: '' });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = () =>
    action(async () => {
      const d = await api(mode === 'login' ? '/login' : '/register', { method: 'POST', body: form });
      session.set(d);
      onAuth(d.user);
    });

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center text-white">
          <div className="text-2xl font-bold">AI Exam & Smart Learning</div>
          <div className="mt-1 text-sm text-indigo-200">Thi trực tuyến · Chấm thông minh · Ôn luyện hiệu quả</div>
        </div>
        <Card className="p-7">
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {[['login', 'Đăng nhập'], ['register', 'Đăng ký']].map(([k, l]) => (
              <button key={k} onClick={() => setMode(k)} className={`rounded-lg py-2 transition ${mode === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
                {l}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {mode === 'register' && <input className={field} placeholder="Họ và tên" value={form.name} onChange={set('name')} />}
            <input className={field} type="email" placeholder="Email" value={form.email} onChange={set('email')} />
            <input className={field} type="password" placeholder="Mật khẩu (≥ 6 ký tự)" value={form.password} onChange={set('password')} onKeyDown={e => e.key === 'Enter' && submit()} />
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
      </div>
    </div>
  );
}
