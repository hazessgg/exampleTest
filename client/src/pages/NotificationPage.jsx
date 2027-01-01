import { Bell } from 'lucide-react';
import { api } from '../api';
import { Card, ErrorBox, PageHeader, PageSkeleton, useAsync } from '../components/ui';

export default function NotificationPage() {
  const exams = useAsync(() => api('/exams'), []);
  if (exams.loading) return <PageSkeleton />;
  if (exams.error) return <ErrorBox message={exams.error} onRetry={exams.reload} />;
  const live = exams.data.filter(e => e.status === 'published');
  return (
    <div className="nbk-enter space-y-6">
      <PageHeader title="Thông báo" subtitle="Thông tin mới nhất từ các lớp và kỳ thi." />
      {live.length === 0 ? <Card className="py-14 text-center"><Bell size={40} className="mx-auto text-slate-300" /><h2 className="mt-3 font-bold text-navy-800">Chưa có thông báo mới</h2><p className="mt-1 text-sm text-slate-500">Thông báo sẽ xuất hiện khi giáo viên công bố đề thi hoặc cập nhật lớp.</p></Card> :
        <div className="space-y-3">{live.map(e => <Card key={e.id} className="flex items-start gap-4"><div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><Bell size={18} /></div><div><h3 className="font-bold text-navy-800">Đề thi đã được công bố</h3><p className="mt-1 text-sm text-slate-500">{e.title} · {e.class_name || 'Chưa gán lớp'} · {e.duration_min} phút</p></div></Card>)}</div>}
    </div>
  );
}
