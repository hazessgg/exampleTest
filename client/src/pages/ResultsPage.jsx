import { Link, useParams } from 'react-router-dom';
import { api, fmtDate, session, TYPE_LABEL } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, Stat, StatusBadge, action, useAsync } from '../components/ui';

export default function ResultsPage() {
  const { id } = useParams();
  const r = useAsync(() => api(`/exams/${id}/results`), [id]);

  if (r.loading) return <Loading />;
  if (r.error) return <ErrorBox message={r.error} onRetry={r.reload} />;

  const { title, stats: s, attempts } = r.data;
  const maxDist = Math.max(1, ...s.dist.map(d => d.n));

  const exportXlsx = async () => {
    const res = await fetch(`/api/exams/${id}/export`, { headers: { Authorization: 'Bearer ' + session.token } });
    if (!res.ok) throw new Error('Không xuất được file');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = title + '.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={<Link to={`/exams/${id}`} className="text-sm text-slate-500 hover:text-brand-600">← Về đề thi</Link>}
        title={'Kết quả: ' + title}
        actions={<Btn variant="ghost" onClick={() => action(exportXlsx)}>Xuất Excel</Btn>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Đã nộp" value={`${s.submitted}/${s.enrolled}`} />
        <Stat label="Điểm TB" value={s.avg ?? '—'} />
        <Stat label="Cao nhất" value={s.max ?? '—'} />
        <Stat label="Thấp nhất" value={s.min ?? '—'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="font-bold text-slate-900">Phổ điểm</h3>
          <div className="mt-6 flex h-48 items-end gap-3">
            {s.dist.map(d => (
              <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
                <div className="text-xs font-semibold text-slate-600">{d.n}</div>
                <div className="w-full rounded-t-lg bg-gradient-to-t from-brand-600 to-violet-400" style={{ height: `${(d.n / maxDist) * 140}px`, minHeight: d.n ? 4 : 0 }} />
                <div className="text-xs text-slate-500">{d.label}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="font-bold text-slate-900">Tỉ lệ đạt từng câu</h3>
          <div className="mt-4 space-y-2.5">
            {s.questions.map(q => {
              const pct = q.rate == null ? null : Math.round(q.rate * 100);
              const weak = pct != null && pct < 40;
              return (
                <div key={q.n} className="flex items-center gap-3 text-sm">
                  <span className="w-20 text-slate-600">Câu {q.n}</span>
                  <span className="w-24 text-xs text-slate-400">{TYPE_LABEL[q.type]}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${weak ? 'bg-rose-500' : 'bg-brand-600'}`} style={{ width: `${pct ?? 0}%` }} />
                  </div>
                  <span className={`w-12 text-right font-semibold ${weak ? 'text-rose-600' : 'text-slate-700'}`}>{pct == null ? '—' : pct + '%'}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-slate-500">Câu màu đỏ có dưới 40% học sinh đạt điểm — nên xem lại bài giảng hoặc cách ra đề.</p>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Học sinh</th>
              <th className="px-5 py-3">Mã đề</th>
              <th className="px-5 py-3">Điểm</th>
              <th className="px-5 py-3">Trạng thái</th>
              <th className="px-5 py-3">Nộp lúc</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {attempts.map(a => (
              <tr key={a.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3"><div className="font-semibold text-slate-800">{a.name}</div><div className="text-xs text-slate-500">{a.email}</div></td>
                <td className="px-5 py-3">{a.code}</td>
                <td className="px-5 py-3 font-bold text-slate-900">{a.submitted_at ? a.total : '—'}</td>
                <td className="px-5 py-3">{a.submitted_at ? <StatusBadge status={a.status} /> : <span className="text-slate-400">Đang làm</span>}</td>
                <td className="px-5 py-3 text-slate-500">{fmtDate(a.submitted_at)}</td>
                <td className="px-5 py-3 text-right">{a.submitted_at && <Link to={`/attempts/${a.id}`} className="font-semibold text-brand-700 hover:underline">Xem / chấm</Link>}</td>
              </tr>
            ))}
            {attempts.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">Chưa có học sinh nào làm bài.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
