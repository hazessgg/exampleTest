import { useState } from 'react';
import { api, session } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, field, toast, useAsync } from '../components/ui';

export default function ClassesPage() {
  const classes = useAsync(() => api('/classes'), []);
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState(null);
  const [members, setMembers] = useState({});

  if (classes.loading) return <Loading />;
  if (classes.error) return <ErrorBox message={classes.error} onRetry={classes.reload} />;

  const create = async () => {
    if (!name.trim()) throw new Error('Nhập tên lớp');
    await api('/classes', { method: 'POST', body: { name: name.trim() } });
    setName('');
    toast('Đã tạo lớp');
    classes.reload();
  };

  const loadMembers = async id => {
    const list = await api(`/classes/${id}/members`);
    setMembers(m => ({ ...m, [id]: list }));
  };

  const toggle = c => {
    if (openId === c.id) return setOpenId(null);
    setOpenId(c.id);
    action(() => loadMembers(c.id));
  };

  const removeMember = (c, u) => {
    if (!confirm(`Xoá ${u.name} khỏi lớp ${c.name}?`)) return;
    action(async () => {
      await api(`/classes/${c.id}/members/${u.id}`, { method: 'DELETE' });
      await loadMembers(c.id);
      classes.reload();
    }, 'Đã xoá học sinh khỏi lớp');
  };

  const deleteClass = c => {
    if (!confirm(`Xoá lớp hệ thống ${c.name}?`)) return;
    action(async () => {
      await api('/admin/classes/' + c.id, { method: 'DELETE' });
      classes.reload();
      toast('Đã xoá lớp');
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Lớp học" subtitle="Tạo lớp và gửi mã lớp cho học sinh để họ tự tham gia." />

      <Card>
        <div className="flex flex-wrap gap-2">
          <input className={`${field} max-w-sm`} placeholder="Tên lớp, ví dụ: 11A1" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && action(create)} />
          <Btn onClick={() => action(create)}>Tạo lớp</Btn>
        </div>
      </Card>

      {classes.data.length === 0 && <Card className="py-10 text-center text-sm text-slate-500">Chưa có lớp nào.</Card>}

      {classes.data.map(c => (
        <Card key={c.id}>
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="font-bold text-slate-900">{c.name}</div>
              <div className="mt-1 text-sm text-slate-500">
                {c.members} học sinh · Mã tham gia{' '}
                <button
                  className="font-mono font-bold text-brand-700 hover:underline"
                  onClick={() => { navigator.clipboard?.writeText(c.code); toast('Đã sao chép mã lớp ' + c.code); }}
                >
                  {c.code}
                </button>
              </div>
            </div>
            <Btn variant="ghost" onClick={() => toggle(c)}>{openId === c.id ? 'Ẩn danh sách' : 'Xem học sinh'}</Btn>
            {c.system_class && session.user?.role === 'admin' && <Btn variant="danger" onClick={() => deleteClass(c)}>Xoá lớp hệ thống</Btn>}
          </div>

          {openId === c.id && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              {!members[c.id] ? (
                <div className="text-sm text-slate-500">Đang tải…</div>
              ) : members[c.id].length === 0 ? (
                <div className="text-sm text-slate-500">Chưa có học sinh. Gửi mã {c.code} cho học sinh để tham gia.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {members[c.id].map(u => (
                    <div key={u.id} className="flex items-center gap-3 py-2.5">
                      <div className="flex-1">
                        <div className="text-sm font-semibold text-slate-800">{u.name}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </div>
                      <Btn variant="danger" className="!px-3 !py-1.5" onClick={() => removeMember(c, u)}>Xoá</Btn>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
