import { useEffect, useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, toast, useAsync } from '../components/ui';

export default function CoursesPage() {
  const courses = useAsync(() => api('/courses'), []);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    if (!selected) return;
    api('/courses/' + selected).then(setDetail).catch(() => setDetail(null));
  }, [selected]);

  if (courses.loading) return <Loading />;
  if (courses.error) return <ErrorBox message={courses.error} onRetry={courses.reload} />;

  const enroll = id => action(async () => {
    await api('/courses/' + id + '/enroll', { method: 'POST' });
    toast('Đã tham gia khóa học');
    setSelected(id);
    courses.reload();
  });

  const complete = id => action(async () => {
    await api('/lessons/' + id + '/progress', { method: 'PUT' });
    setDetail(await api('/courses/' + selected));
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Khóa học" subtitle="Khám phá khóa học và theo dõi bài học đã hoàn thành." />
      <div className="grid gap-4 md:grid-cols-2">
        {courses.data.map(c => (
          <Card key={c.id}>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{c.subject || 'Khóa học'} · {c.teacher_name}</div>
            <h2 className="mt-1 font-bold text-slate-900">{c.title}</h2>
            <p className="mt-2 text-sm text-slate-500">{c.description || 'Chưa có mô tả.'}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-slate-500">{c.lesson_count} bài · {c.completed}/{c.lesson_count} hoàn thành</span>
              {c.enrolled ? <Btn variant="ghost" onClick={() => setSelected(c.id)}>Học tiếp</Btn> : <Btn onClick={() => enroll(c.id)}>Tham gia</Btn>}
            </div>
          </Card>
        ))}
        {courses.data.length === 0 && <Card className="py-10 text-center text-slate-500">Chưa có khóa học công khai.</Card>}
      </div>

      {detail && (
        <Card>
          <h2 className="text-xl font-bold text-slate-900">{detail.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{detail.description}</p>
          <div className="mt-5 space-y-3">
            {detail.lessons.map(l => (
              <div key={l.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-slate-800">{l.position}. {l.title}</h3>
                  {l.completed ? <span className="text-sm font-semibold text-emerald-700">Đã hoàn thành</span> : <Btn variant="soft" className="!py-1.5" onClick={() => complete(l.id)}>Hoàn thành</Btn>}
                </div>
                {l.content && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{l.content}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
