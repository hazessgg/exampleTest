import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpenCheck, CheckCircle2, Clock3, GraduationCap, Layers3, LibraryBig, Search } from 'lucide-react';
import { api } from '../api';
import { Card, ErrorBox, Loading, action, toast, useAsync } from '../components/ui';

export default function CoursesPage() {
  const courses = useAsync(() => api('/courses'), []);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    if (!selected) return;
    setDetailLoading(true);
    api('/courses/' + selected)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false));
  }, [selected]);

  if (courses.loading) return <Loading />;
  if (courses.error) return <ErrorBox message={courses.error} onRetry={courses.reload} />;

  const visible = useMemo(() => courses.data.filter(c => {
    const matchText = `${c.title} ${c.subject || ''} ${c.description || ''}`.toLowerCase().includes(query.toLowerCase());
    const matchFilter = filter === 'all' || (filter === 'joined' && c.enrolled) || (filter === 'available' && !c.enrolled);
    return matchText && matchFilter;
  }), [courses.data, query, filter]);

  const enroll = id => action(async () => {
    await api('/courses/' + id + '/enroll', { method: 'POST' });
    toast('Đã tham gia khóa học');
    setSelected(id);
    courses.reload();
  });

  const complete = id => action(async () => {
    await api('/lessons/' + id + '/progress', { method: 'PUT' });
    setDetail(await api('/courses/' + selected));
    courses.reload();
  });

  const totalLessons = courses.data.reduce((sum, c) => sum + (+c.lesson_count || 0), 0);
  const completedLessons = courses.data.reduce((sum, c) => sum + (+c.completed || 0), 0);
  const joined = courses.data.filter(c => c.enrolled).length;

  return (
    <div className="nbk-enter space-y-6">
      <section className="school-hero-photo overflow-hidden rounded-3xl p-6 text-white shadow-elevated sm:p-9">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-gold-500"><LibraryBig size={16} /> Kho khóa học NBK</div>
          <h1 className="mt-3 font-heading text-3xl font-bold sm:text-4xl">Học theo lộ trình, tiến bộ từng bài học</h1>
          <p className="mt-3 text-sm leading-relaxed text-blue-100 sm:text-base">Khám phá khóa học công khai, tham gia và tiếp tục bài học từ đúng nơi bạn đã dừng lại.</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ['Đã tham gia', joined, GraduationCap],
          ['Tổng bài học', totalLessons, Layers3],
          ['Đã hoàn thành', completedLessons, BookOpenCheck]
        ].map(([label, value, Icon]) => (
          <Card key={label} className="flex items-center gap-4">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon size={21} /></div>
            <div><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div><div className="mt-1 text-2xl font-bold text-navy-800">{value}</div></div>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
        <label className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm khóa học hoặc môn học..." />
        </label>
        <select className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Tất cả khóa học</option>
          <option value="joined">Đã tham gia</option>
          <option value="available">Chưa tham gia</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <Card className="py-14 text-center">
          <GraduationCap size={42} className="mx-auto text-slate-300" />
          <h2 className="mt-3 font-bold text-navy-800">Không tìm thấy khóa học</h2>
          <p className="mt-1 text-sm text-slate-500">Thử thay đổi từ khóa hoặc bộ lọc.</p>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.map(c => {
            const total = +c.lesson_count || 0;
            const done = +c.completed || 0;
            const percent = total ? Math.round(done / total * 100) : 0;
            return (
              <Card key={c.id} className="nbk-card overflow-hidden p-0">
                <div className="h-1.5 bg-gradient-to-r from-navy-800 via-brand-600 to-gold-500" />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600"><GraduationCap size={24} /></div>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${c.enrolled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{c.enrolled ? 'Đã tham gia' : 'Có thể tham gia'}</span>
                  </div>
                  <div className="mt-4 text-xs font-bold uppercase tracking-wider text-gold-600">{c.subject || 'Khóa học'}</div>
                  <h2 className="mt-1 text-xl font-bold text-navy-800">{c.title}</h2>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-500">{c.description || 'Khóa học chưa có mô tả.'}</p>
                  <div className="mt-5">
                    <div className="mb-2 flex justify-between text-xs text-slate-500"><span>{done}/{total} bài hoàn thành</span><b className="text-navy-800">{percent}%</b></div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${percent}%` }} /></div>
                  </div>
                  <button onClick={() => c.enrolled ? setSelected(c.id) : enroll(c.id)} className="nbk-button nbk-button-primary mt-5 w-full">
                    {c.enrolled ? 'Tiếp tục học' : 'Tham gia khóa học'} <ArrowRight size={16} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {selected && (
        <Card className="nbk-enter">
          {detailLoading || !detail ? (
            <div className="space-y-3"><div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200" /><div className="h-24 animate-pulse rounded-xl bg-slate-100" /></div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="text-xs font-bold uppercase tracking-wider text-gold-600">{detail.subject || 'Khóa học'}</div><h2 className="mt-1 text-2xl font-bold text-navy-800">{detail.title}</h2><p className="mt-2 text-sm text-slate-500">{detail.description || 'Khóa học chưa có mô tả.'}</p></div>
                <button onClick={() => { setSelected(null); setDetail(null); }} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600">Đóng</button>
              </div>
              <div className="mt-6 space-y-3">
                {detail.lessons.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">Khóa học chưa có bài học.</div>
                ) : detail.lessons.map(l => (
                  <div key={l.id} className={`rounded-2xl border p-4 ${l.completed ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${l.completed ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-50 text-brand-600'}`}>{l.completed ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}</div>
                      <div className="min-w-0 flex-1"><h3 className="font-bold text-navy-800">{l.position}. {l.title}</h3>{l.content && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{l.content}</p>}</div>
                      {!l.completed && <button onClick={() => complete(l.id)} className="nbk-button nbk-button-primary shrink-0">Hoàn thành</button>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
