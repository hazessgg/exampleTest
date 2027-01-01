import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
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
    <div className="space-y-8">
      <PageHeader title="Tổng quan" subtitle="Tạo đề, theo dõi bài đang thi và chấm bài ở một nơi." />

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold text-slate-900">Tạo đề thi</h2>
          <p className="mt-1 text-sm text-slate-500">Tự soạn giống tài liệu hoặc tải DOCX/PDF/TXT.</p>
        </div>
        <Link to="/exams/new" className="inline-flex justify-center rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">Tự tạo câu hỏi</Link>
      </Card>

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

