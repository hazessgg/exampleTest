import { Link } from 'react-router-dom';
import { api } from '../api';
import { Card, ErrorBox, PageHeader, PageSkeleton, useAsync } from '../components/ui';

export default function AttemptHistoryPage() {
  const exams = useAsync(() => api('/exams'), []);
  if (exams.loading) return <PageSkeleton />;
  if (exams.error) return <ErrorBox message={exams.error} onRetry={exams.reload} />;
  const done = exams.data.filter(e => e.submitted_at);
  return (
    <div className="nbk-enter space-y-6">
      <PageHeader title="Lịch sử làm bài" subtitle="Xem lại các bài thi đã nộp và kết quả." />
      {done.length === 0 ? <Card className="py-14 text-center"><h2 className="font-bold text-navy-800">Chưa có bài thi đã nộp</h2><p className="mt-1 text-sm text-slate-500">Khi bạn hoàn thành bài thi, kết quả sẽ xuất hiện tại đây.</p></Card> :
        <div className="space-y-3">{done.map(e => <Card key={e.attempt_id} className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-bold text-navy-800">{e.title}</h2><p className="text-sm text-slate-500">{e.class_name} · Điểm {e.total}/10</p></div><Link to={`/attempts/${e.attempt_id}`} className="rounded-xl bg-brand-50 px-4 py-2 text-sm font-bold text-brand-700">Xem kết quả</Link></Card>)}</div>}
    </div>
  );
}
