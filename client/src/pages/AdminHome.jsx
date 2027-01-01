import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, toast, useAsync } from '../components/ui';

export default function AdminHome() {
  const overview = useAsync(() => api('/admin/overview'), []);
  const users = useAsync(() => api('/admin/users'), []);
  const classes = useAsync(() => api('/classes'), []);
  const [savingId, setSavingId] = useState(null);
  const [seeding, setSeeding] = useState(false);

  if (overview.loading || users.loading || classes.loading) return <Loading />;
  if (overview.error) return <ErrorBox message={overview.error} onRetry={overview.reload} />;
  if (users.error) return <ErrorBox message={users.error} onRetry={users.reload} />;

  const o = overview.data;
  const changeRole = (id, role) => action(async () => {
    setSavingId(id);
    try {
      await api('/admin/users/' + id, { method: 'PUT', body: { role } });
      users.reload();
    } finally {
      setSavingId(null);
    }
  });
  const seedClasses = () => action(async () => {
    setSeeding(true);
    try {
      const r = await api('/admin/classes/seed', { method: 'POST' });
      toast(`Đã tạo ${r.created}/${r.total} lớp hệ thống`);
      classes.reload();
    } finally {
      setSeeding(false);
    }
  });
  const recreateClass = c => action(async () => {
    const r = await api('/admin/classes/' + c.id + '/recreate', { method: 'POST' });
    toast(`Đã tạo lại mã lớp ${c.name}: ${r.code}`);
  });
  const deleteClass = c => action(async () => {
    if (!confirm(`Xóa lớp ${c.name}?`)) return;
    await api('/admin/classes/' + c.id, { method: 'DELETE' });
    toast(`Đã xóa ${c.name}`);
    classes.reload();
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Quản trị hệ thống" subtitle="Theo dõi tài khoản và dữ liệu nền tảng." />
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold text-slate-900">Lớp học hệ thống</h2>
          <p className="mt-1 text-sm text-slate-500">Tạo 10A1–10A15, 11A1–11A15, 12A1–12A15. Chỉ owner được quản lý.</p>
        </div>
        <Btn onClick={seedClasses} disabled={seeding}>{seeding ? 'Đang tạo...' : 'Tạo 45 lớp chuẩn'}</Btn>
      </Card>

      {classes.data?.length > 0 && (
        <Card>
          <h2 className="font-bold text-slate-900">Danh sách lớp hệ thống</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {classes.data.map(c => (
              <div key={c.id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-800">{c.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{c.code}</div>
                </div>
                <Btn variant="ghost" className="!px-2 !py-1.5" onClick={() => recreateClass(c)}>Tạo lại</Btn>
                <Btn variant="danger" className="!px-2 !py-1.5" onClick={() => deleteClass(c)}>Xóa</Btn>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Tài khoản', o.users.total],
          ['Quản trị', o.users.admins],
          ['Giáo viên', o.users.teachers],
          ['Học sinh', o.users.students],
          ['Lớp học', o.content.classes],
          ['Đề thi', o.content.exams],
          ['Bài làm', o.content.attempts]
        ].map(([label, value]) => (
          <Card key={label}>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{value}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">Tài khoản</h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Họ tên</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Vai trò</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.data.map(u => (
              <tr key={u.id}>
                <td className="px-5 py-3 font-semibold text-slate-800">{u.name}</td>
                <td className="px-5 py-3 text-slate-500">{u.email}</td>
                <td className="px-5 py-3">
                  <select
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                    value={u.role}
                    disabled={savingId === u.id}
                    onChange={e => changeRole(u.id, e.target.value)}
                  >
                    <option value="admin">Quản trị</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="student">Học sinh</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
