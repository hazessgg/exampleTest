import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Badge, Btn, Card, Empty, ErrorBox, Loading, PageHeader, StatusBadge, action, field, toast, useAsync } from '../components/ui';

export default function StudentHome() {
  const nav = useNavigate();
  const exams = useAsync(() => api('/exams'), []);
  const classes = useAsync(() => api('/classes'), []);
  const [code, setCode] = useState('');

  if (exams.loading || classes.loading) return <Loading />;
  if (exams.error) return <ErrorBox message={exams.error} onRetry={exams.reload} />;

  const E = exams.data, C = classes.data;

  const join = () =>
    action(async () => {
      if (!code.trim()) throw new Error('Nhập mã lớp');
      const c = await api('/join', { method: 'POST', body: { code } });
      setCode('');
      toast('Đã vào lớp ' + c.name);
      exams.reload();
      classes.reload();
    });

  const start = e => {
    if (!e.attempt_id && !confirm(`Đồng hồ sẽ chạy ngay khi bắt đầu (${e.duration_min} phút). Bắt đầu?`)) return;
    nav('/take/' + e.id);
  };

  return (
    <div className="space-y-8">
      <div className="school-hero-photo rounded-2xl p-5 text-white sm:p-7">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-blue-200">Trường THPT Nguyễn Bỉnh Khiêm</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Tri thức hôm nay – Kiến tạo tương lai</h1>
        <p className="mt-2 text-sm text-blue-100">Nhơn Trạch – Đồng Nai · Nền tảng học tập và ôn luyện trực tuyến</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['Lớp học', C.length, '/classes'],
          ['Bài thi', E.length, '/attempts'],
          ['Khóa học', '—', '/courses']
        ].map(([label, value, href]) => (
          <Link key={label} to={href} className="nbk-card rounded-2xl p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
            <div className="mt-2 text-3xl font-bold text-navy-800">{value}</div>
          </Link>
        ))}
      </div>
      <PageHeader title="Bài kiểm tra của tôi" subtitle={C.length ? `Bạn đang học ${C.length} lớp` : 'Tham gia lớp để nhận bài kiểm tra.'} />

      {E.length === 0 ? (
        <Empty title="Chưa có bài kiểm tra nào">Khi giáo viên mở bài cho lớp của bạn, bài sẽ hiện ở đây.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {E.map(e => (
            <Card key={e.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-slate-900">{e.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{e.class_name} · {e.duration_min} phút</p>
                </div>
                {e.attempt_id && <StatusBadge status={e.status} />}
              </div>
              <div className="mt-5 flex items-center justify-between">
                {e.submitted_at ? (
                  <>
                    <span className="text-sm text-slate-600">Điểm: <b className="text-lg text-brand-700">{e.total}</b>/10</span>
                    <Link to={`/attempts/${e.attempt_id}`} className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">Xem bài</Link>
                  </>
                ) : (
                  <Btn onClick={() => start(e)}>{e.attempt_id ? 'Làm tiếp' : 'Bắt đầu làm bài'}</Btn>
                )}

                {E.filter(e => e.opens_at && new Date(e.opens_at) > new Date()).length > 0 && (
                  <Card>
                    <h2 className="font-bold text-navy-800">Lịch thi sắp tới</h2>
                    <div className="mt-4 space-y-3">
                      {E.filter(e => e.opens_at && new Date(e.opens_at) > new Date()).sort((a,b) => new Date(a.opens_at)-new Date(b.opens_at)).map(e => (
                        <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                          <div><div className="font-semibold text-navy-800">{e.title}</div><div className="text-sm text-slate-500">{new Date(e.opens_at).toLocaleString('vi-VN')} · {e.duration_min} phút</div></div>
                          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">Sắp mở</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <h2 className="font-bold text-slate-900">Tham gia lớp mới</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input className={`${field} max-w-xs font-mono uppercase`} placeholder="Mã lớp (6 ký tự)" value={code} onChange={e => setCode(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && action(join)} />
          <Btn onClick={() => action(join)}>Tham gia</Btn>
        </div>
        {C.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{C.map(c => <Badge key={c.id} tone="brand">{c.name}</Badge>)}</div>}
      </Card>
    </div>
  );
}
