import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, GraduationCap, Library, Plus, Users } from 'lucide-react';
import { api, session } from '../api';
import { Badge, Btn, Card, Empty, ErrorBox, Loading, PageHeader, Stat, action, field, toast, useAsync } from '../components/ui';

export default function TeacherHome() {
  const nav = useNavigate();
  const summary = useAsync(() => api('/summary'), []);
  const exams = useAsync(() => api('/exams'), []);
  const classes = useAsync(() => api('/classes'), []);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(45);
  const [classId, setClassId] = useState('');

  if (summary.loading || exams.loading || classes.loading) return <Loading />;
  if (exams.error) return <ErrorBox message={exams.error} onRetry={exams.reload} />;

  const s = summary.data || {};
  const E = exams.data, C = classes.data;
  const greeting = new Date().getHours() < 12 ? 'Chào buổi sáng' : new Date().getHours() < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  const upload = async () => {
    if (!file) throw new Error('Chọn file DOCX/PDF/TXT trước');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title);
    fd.append('duration', duration);
    fd.append('class_id', classId);
    const r = await api('/exams/upload', { method: 'POST', body: fd });
    toast(`Đã đọc ${r.count} câu. Hãy kiểm tra trước khi công bố.`);
    nav('/exams/' + r.id);
  };

  return (
    <div className="nbk-enter space-y-6">
      <section className="school-hero-photo relative overflow-hidden rounded-3xl p-6 text-white shadow-elevated sm:p-9">
        <div className="relative z-10 max-w-3xl">
          <div className="text-xs font-bold uppercase tracking-[0.22em] text-gold-500">NBK Learning Portal</div>
          <h1 className="mt-3 font-heading text-3xl font-bold sm:text-4xl">{greeting}, {session.user?.name || 'giáo viên'}!</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
            Nền tảng quản lý học tập và tổ chức thi trực tuyến dành cho Trường THPT Nguyễn Bỉnh Khiêm.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/exams/new" className="nbk-button nbk-button-gold"><Plus size={17} /> Tạo đề thi</Link>
            <Link to="/classes" className="nbk-button border border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20">Quản lý lớp học <ArrowRight size={17} /></Link>
          </div>
        </div>
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold-500/15 blur-3xl" />
      </section>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-navy-800">Bắt đầu ngay</h2>
          <span className="text-xs text-slate-500">Chọn công việc bạn muốn thực hiện</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: 'Tạo đề thi', text: 'Soạn trực tiếp hoặc tải file đề.', icon: ClipboardCheck, to: '/exams/new', tone: 'bg-brand-50 text-brand-600' },
            { title: 'Quản lý lớp', text: 'Theo dõi học sinh và mã tham gia.', icon: Users, to: '/classes', tone: 'bg-sky-50 text-sky-700' },
            { title: 'Kho học liệu', text: 'Quản lý khóa học và bài học.', icon: Library, to: '/courses', tone: 'bg-amber-50 text-amber-700' },
            { title: 'Ngân hàng câu hỏi', text: 'Sắp xếp câu hỏi theo chủ đề.', icon: GraduationCap, to: '/question-bank', tone: 'bg-violet-50 text-violet-700' }
          ].map(({ title, text, icon: Icon, to, tone }) => (
            <Link key={title} to={to} className="nbk-card group rounded-2xl p-5">
              <div className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon size={21} /></div>
              <h3 className="mt-4 font-bold text-navy-800">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{text}</p>
              <div className="mt-4 flex items-center gap-1 text-sm font-bold text-brand-600">Tiếp tục <ArrowRight size={15} className="transition group-hover:translate-x-1" /></div>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Lớp học" value={C.length} />
        <Stat label="Học sinh" value={s.students ?? 0} />
        <Stat label="Đề đang mở" value={s.live ?? 0} />
        <Stat label="Điểm trung bình" value={s.avg ?? '—'} />
        <Stat label="Lượt nộp bài" value={s.submitted ?? 0} />
        <Stat label="Đã chấm" value={s.graded ?? 0} />
        <Stat label="Chờ chấm" value={s.waiting ?? 0} />
        <Stat label="Tổng đề thi" value={E.length} />
      </div>

      <Card>
        <h2 className="font-bold text-slate-900">Tạo đề mới từ file</h2>
        <p className="mt-1 text-sm text-slate-500">
          Tải file DOCX, PDF hoặc TXT. Mỗi câu bắt đầu bằng "Câu 1.", đáp án ghi "Đáp án: B", điểm ghi "Điểm: 0.25".
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <input type="file" accept=".docx,.pdf,.txt" onChange={e => setFile(e.target.files[0])} className="text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-brand-50 file:px-4 file:py-2.5 file:font-semibold file:text-brand-700" />
          <input className={field} placeholder="Tên bài kiểm tra (để trống = tên file)" value={title} onChange={e => setTitle(e.target.value)} />
          <div className="flex items-center gap-2">
            <input type="number" className={`${field} w-28`} value={duration} onChange={e => setDuration(e.target.value)} />
            <span className="text-sm text-slate-500">phút</span>
          </div>
          <select className={field} value={classId} onChange={e => setClassId(e.target.value)}>
            <option value="">— Chọn lớp (có thể chọn sau) —</option>
            {C.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="mt-4">
          <Btn onClick={() => action(upload)}>Đọc đề và mở trình soạn</Btn>
        </div>
      </Card>

      <div>
        <h2 className="mb-3 font-bold text-slate-900">Đề thi của bạn</h2>
        {E.length === 0 ? (
          <Empty title="Chưa có đề nào">Tải một file đề ở trên để bắt đầu.</Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {E.map(e => (
              <Card key={e.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/exams/${e.id}`} className="block truncate font-bold text-slate-900 hover:text-brand-600">{e.title}</Link>
                    <div className="mt-1 text-sm text-slate-500">{e.class_name || 'Chưa gán lớp'} · {e.duration_min} phút</div>
                  </div>
                  <Badge tone={e.status === 'published' ? 'emerald' : 'amber'}>{e.status === 'published' ? 'Đang mở' : 'Nháp'}</Badge>
                </div>
                <div className="mt-5 flex items-center justify-between text-sm text-slate-600">
                  <span>{e.variants} mã đề · {e.submitted} bài nộp</span>
                  <div className="flex gap-2">
                    <Link to={`/exams/${e.id}`} className="rounded-lg px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50">Soạn đề</Link>
                    <Link to={`/exams/${e.id}/results`} className="rounded-lg px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50">Kết quả</Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

