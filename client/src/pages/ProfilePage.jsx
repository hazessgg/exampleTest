import { UserRound } from 'lucide-react';
import { session } from '../api';
import { Card, PageHeader } from '../components/ui';

export default function ProfilePage() {
  const u = session.user || {};
  return (
    <div className="nbk-enter space-y-6">
      <PageHeader title="Hồ sơ cá nhân" subtitle="Thông tin tài khoản trong hệ thống." />
      <Card className="max-w-2xl">
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-navy-800 text-2xl font-bold text-white">{u.name?.charAt(0)?.toUpperCase()}</div>
          <div><h2 className="text-xl font-bold text-navy-800">{u.name}</h2><p className="text-sm text-slate-500">{u.role === 'teacher' ? 'Giáo viên' : u.role === 'admin' ? 'Quản trị viên' : 'Học sinh'}</p></div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Tên tài khoản</div><b className="text-navy-800">{u.name}</b></div>
          <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Vai trò</div><b className="text-navy-800">{u.role}</b></div>
        </div>
      </Card>
    </div>
  );
}
