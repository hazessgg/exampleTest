import { Link } from 'react-router-dom';
import { api } from '../api';
import { Badge, Card, ErrorBox, PageHeader, PageSkeleton, useAsync } from '../components/ui';

export default function ExamIndexPage() {
  const exams = useAsync(() => api('/exams'), []);
  if (exams.loading) return <PageSkeleton />;
  if (exams.error) return <ErrorBox message={exams.error} onRetry={exams.reload} />;
  return (
    <div className="nbk-enter space-y-6">
      <PageHeader title="Đề thi" subtitle="Quản lý đề thi và theo dõi trạng thái công bố." actions={<Link to="/exams/new" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white">Tạo đề thủ công</Link>} />
      {exams.data.length === 0 ? <Card className="py-14 text-center"><h2 className="font-bold text-navy-800">Chưa có đề thi</h2><p className="mt-1 text-sm text-slate-500">Tạo đề thủ công hoặc tải file DOCX/PDF/TXT.</p></Card> :
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{exams.data.map(e => <Card key={e.id}><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-navy-800">{e.title}</h2><p className="mt-1 text-sm text-slate-500">{e.class_name || 'Chưa gán lớp'} · {e.duration_min} phút</p></div><Badge tone={e.status === 'published' ? 'emerald' : 'amber'}>{e.status === 'published' ? 'Đang mở' : 'Nháp'}</Badge></div><div className="mt-5 flex gap-2"><Link to={`/exams/${e.id}`} className="rounded-xl bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700">Soạn đề</Link><Link to={`/exams/${e.id}/results`} className="rounded-xl bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700">Kết quả</Link></div></Card>)}</div>}
    </div>
  );
}
