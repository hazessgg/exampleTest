import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, useAsync } from '../components/ui';

export default function AdminHome() {
  const overview = useAsync(() => api('/admin/overview'), []);
  const users = useAsync(() => api('/admin/users'), []);
  const [savingId, setSavingId] = useState(null);

  if (overview.loading || users.loading) return <Loading />;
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

  return (
    <div className="space-y-6">
      <PageHeader title="Quản trị hệ thống" subtitle="Theo dõi tài khoản và dữ liệu nền tảng." />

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
