import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, field, toast, useAsync } from '../components/ui';

export default function TeacherCoursesPage() {
  const courses = useAsync(() => api('/courses'), []);
  const [form, setForm] = useState({ title: '', subject: '', description: '', published: false });
  const [lesson, setLesson] = useState({ courseId: '', title: '', content: '', position: 1 });

  if (courses.loading) return <Loading />;
  if (courses.error) return <ErrorBox message={courses.error} onRetry={courses.reload} />;

  const createCourse = () => action(async () => {
    if (!form.title.trim()) throw new Error('Nhập tên khóa học');
    await api('/courses', { method: 'POST', body: form });
    setForm({ title: '', subject: '', description: '', published: false });
    toast('Đã tạo khóa học');
    courses.reload();
  });

  const addLesson = () => action(async () => {
    if (!lesson.courseId || !lesson.title.trim()) throw new Error('Chọn khóa học và nhập tên bài');
    await api('/courses/' + lesson.courseId + '/lessons', { method: 'POST', body: lesson });
    setLesson({ courseId: lesson.courseId, title: '', content: '', position: +lesson.position + 1 });
    toast('Đã thêm bài học');
    courses.reload();
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Khóa học" subtitle="Tạo khóa học, bài học và công khai cho học sinh." />
      <Card>
        <div className="grid gap-3 md:grid-cols-2">
          <input className={field} placeholder="Tên khóa học" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          <input className={field} placeholder="Môn học" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} />
          <textarea className={`${field} md:col-span-2`} rows="3" placeholder="Mô tả khóa học" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} />
            Công khai để học sinh tham gia
          </label>
        </div>
        <Btn className="mt-4" onClick={createCourse}>Tạo khóa học</Btn>
      </Card>

      <Card>
        <h2 className="font-bold text-slate-900">Thêm bài học</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <select className={field} value={lesson.courseId} onChange={e => setLesson({ ...lesson, courseId: e.target.value })}>
            <option value="">Chọn khóa học</option>
            {courses.data.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <input type="number" min="1" className={field} value={lesson.position} onChange={e => setLesson({ ...lesson, position: e.target.value })} />
          <input className={`${field} md:col-span-2`} placeholder="Tên bài học" value={lesson.title} onChange={e => setLesson({ ...lesson, title: e.target.value })} />
          <textarea className={`${field} md:col-span-2`} rows="5" placeholder="Nội dung bài học" value={lesson.content} onChange={e => setLesson({ ...lesson, content: e.target.value })} />
        </div>
        <Btn className="mt-4" onClick={addLesson}>Thêm bài học</Btn>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {courses.data.map(c => (
          <Card key={c.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900">{c.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{c.subject || 'Chưa phân môn'} · {c.lesson_count} bài · {c.student_count} học sinh</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.published ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{c.published ? 'Công khai' : 'Nháp'}</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
