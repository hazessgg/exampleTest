import { useState } from 'react';
import { ArrowRight, BookOpen, GraduationCap, Search, SlidersHorizontal, Users } from 'lucide-react';
import { api, session } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, field, toast, useAsync } from '../components/ui';

export default function ClassesPage() {
  const classes = useAsync(() => api('/classes'), []);
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState(null);
  const [members, setMembers] = useState({});
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('all');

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

  const visibleClasses = classes.data.filter(c =>
    (!query || c.name.toLowerCase().includes(query.toLowerCase())) &&
    (subject === 'all' || c.name.toLowerCase().includes(subject.toLowerCase()))
  );

  return (
    <div className="nbk-enter space-y-6">
      <section className="school-hero-photo relative overflow-hidden rounded-3xl px-6 py-10 text-white shadow-elevated sm:px-10 sm:py-14">
        <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-blue-100 backdrop-blur">
            <GraduationCap size={15} /> NBK LEARNING PORTAL
          </div>
          <h1 className="font-heading text-3xl font-bold leading-tight sm:text-5xl">KHÔNG GIAN HỌC TẬP NBK</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
            Nơi kết nối lớp học, tài liệu và hành trình chinh phục tri thức của học sinh Nguyễn Bỉnh Khiêm.
          </p>
          <button onClick={() => document.getElementById('class-list')?.scrollIntoView({ behavior: 'smooth' })} className="nbk-button nbk-button-gold mt-6">
            Khám phá lớp học <ArrowRight size={17} />
          </button>
        </div>
      </section>

      <section className="school-gate-photo overflow-hidden rounded-3xl p-6 text-white shadow-elevated sm:p-8">
        <div className="max-w-xl">
          <div className="text-xs font-bold uppercase tracking-[0.22em] text-gold-500">Đoàn trường Nguyễn Bỉnh Khiêm</div>
          <h2 className="mt-2 text-2xl font-bold">Kết nối hoạt động đoàn – học sinh – nhà trường</h2>
          <p className="mt-3 text-sm leading-relaxed text-blue-100">Không gian học tập kết hợp thông tin, hoạt động giáo dục và tinh thần cộng đồng của trường.</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Lớp học của tôi', classes.data.length, Users],
          ['Bài tập được giao', '—', BookOpen],
          ['Bài kiểm tra', '—', SlidersHorizontal],
          ['Hoạt động gần đây', '—', GraduationCap]
        ].map(([label, value, Icon]) => (
          <div key={label} className="nbk-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon size={18} /></span>
            </div>
            <div className="mt-3 text-2xl font-bold text-navy-800">{value}</div>
          </div>
        ))}
      </div>

      {session.user?.role === 'teacher' && <Card>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input className={`${field} sm:max-w-sm`} placeholder="Tên lớp, ví dụ: 11A1" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && action(create)} />
          <Btn onClick={() => action(create)}>Tạo lớp</Btn>
        </div>
      </Card>}

      <div id="class-list" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${field} pl-10`} value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm lớp theo tên..." />
        </label>
        <select className={`${field} sm:max-w-xs`} value={subject} onChange={e => setSubject(e.target.value)}>
          <option value="all">Tất cả khối/lớp</option>
          <option value="10A">Khối 10</option>
          <option value="11A">Khối 11</option>
          <option value="12A">Khối 12</option>
        </select>
      </div>

      {visibleClasses.length === 0 ? (
        <Card className="py-12 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Users size={26} /></div>
          <h2 className="mt-4 font-bold text-navy-800">Chưa tìm thấy lớp học</h2>
          <p className="mt-1 text-sm text-slate-500">Thử thay đổi từ khóa hoặc bộ lọc.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleClasses.map(c => (
        <Card key={c.id} className="nbk-card overflow-hidden p-0">
          <div className="h-1.5 bg-gradient-to-r from-navy-800 via-brand-600 to-gold-500" />
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Users size={22} /></div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold uppercase tracking-wider text-gold-600">{c.system_class ? 'Lớp hệ thống' : 'Lớp học'}</div>
                <div className="mt-1 truncate text-xl font-bold text-navy-800">{c.name}</div>
                <div className="mt-1 text-sm text-slate-500">Giáo viên chủ nhiệm · Đang cập nhật</div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <div><div className="text-xs text-slate-500">Thành viên</div><b className="text-navy-800">{c.members}</b></div>
              <div><div className="text-xs text-slate-500">Mã tham gia</div><button className="font-mono font-bold text-brand-600" onClick={() => { navigator.clipboard?.writeText(c.code); toast('Đã sao chép mã lớp ' + c.code); }}>{c.code}</button></div>
            </div>
            <div className="mt-5 flex items-center justify-between">
              <Btn variant="ghost" onClick={() => toggle(c)}>{openId === c.id ? 'Ẩn danh sách' : 'Xem học sinh'}</Btn>
              <button className="nbk-button nbk-button-primary" onClick={() => toggle(c)}>Truy cập lớp <ArrowRight size={16} /></button>
            </div>
            {c.system_class && session.user?.role === 'admin' && <div className="mt-3 border-t border-slate-100 pt-3"><Btn variant="danger" onClick={() => deleteClass(c)}>Xoá lớp hệ thống</Btn></div>}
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
      )}
    </div>
  );
}
