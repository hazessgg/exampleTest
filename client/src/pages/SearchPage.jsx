import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../api';
import { Card, ErrorBox, PageHeader, PageSkeleton, useAsync } from '../components/ui';

export default function SearchPage() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const exams = useAsync(() => api('/exams'), []);
  const classes = useAsync(() => api('/classes'), []);
  const courses = useAsync(() => api('/courses'), []);
  const results = useMemo(() => {
    const needle = q.toLowerCase();
    if (!needle) return { exams: [], classes: [], courses: [] };
    return {
      exams: (exams.data || []).filter(x => `${x.title} ${x.class_name || ''}`.toLowerCase().includes(needle)),
      classes: (classes.data || []).filter(x => x.name.toLowerCase().includes(needle)),
      courses: (courses.data || []).filter(x => `${x.title} ${x.subject || ''}`.toLowerCase().includes(needle))
    };
  }, [q, exams.data, classes.data, courses.data]);
  if (exams.loading || classes.loading || courses.loading) return <PageSkeleton />;
  if (exams.error || classes.error || courses.error) return <ErrorBox message="Không thể tải kết quả tìm kiếm." />;
  const total = results.exams.length + results.classes.length + results.courses.length;
  return (
    <div className="nbk-enter space-y-6">
      <PageHeader title="Tìm kiếm" subtitle={`Kết quả cho “${q}”`} />
      {total === 0 ? <Card className="py-14 text-center"><Search className="mx-auto text-slate-300" size={40} /><h2 className="mt-3 font-bold text-navy-800">Không tìm thấy kết quả</h2><p className="mt-1 text-sm text-slate-500">Thử từ khóa khác hoặc kiểm tra chính tả.</p></Card> : (
        <div className="grid gap-4 md:grid-cols-3">
          {results.classes.length > 0 && <Card><h2 className="font-bold text-navy-800">Lớp học</h2><div className="mt-3 space-y-2">{results.classes.map(x => <Link key={x.id} to="/classes" className="block rounded-xl bg-slate-50 p-3 text-sm font-semibold hover:bg-brand-50">{x.name}</Link>)}</div></Card>}
          {results.exams.length > 0 && <Card><h2 className="font-bold text-navy-800">Đề thi</h2><div className="mt-3 space-y-2">{results.exams.map(x => <Link key={x.id} to={`/exams/${x.id}`} className="block rounded-xl bg-slate-50 p-3 text-sm font-semibold hover:bg-brand-50">{x.title}</Link>)}</div></Card>}
          {results.courses.length > 0 && <Card><h2 className="font-bold text-navy-800">Kho học liệu</h2><div className="mt-3 space-y-2">{results.courses.map(x => <Link key={x.id} to="/courses" className="block rounded-xl bg-slate-50 p-3 text-sm font-semibold hover:bg-brand-50">{x.title}</Link>)}</div></Card>}
        </div>
      )}
    </div>
  );
}
