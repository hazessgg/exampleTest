import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, field, toast, useAsync } from '../components/ui';

const empty = { subject: '', grade_level: '', topic: '', difficulty: 'comprehension', type: 'mcq', text: '', points: 1, answer: '', options: ['', '', '', ''] };

export default function QuestionBankPage() {
  const questions = useAsync(() => api('/question-bank'), []);
  const [q, setQ] = useState(empty);
  const [search, setSearch] = useState('');
  const set = k => e => setQ(v => ({ ...v, [k]: e.target.value }));

  if (questions.loading) return <Loading />;
  if (questions.error) return <ErrorBox message={questions.error} onRetry={questions.reload} />;

  const save = () => action(async () => {
    if (q.type === 'mcq' && (q.answer === '' || q.options.some(o => !o.trim()))) throw new Error('Nhập đủ 4 đáp án và chọn đáp án đúng');
    await api('/question-bank', { method: 'POST', body: { ...q, answer: q.type === 'mcq' ? Number(q.answer) : q.answer } });
    setQ(empty);
    toast('Đã lưu câu hỏi');
    questions.reload();
  });

  const remove = id => action(async () => {
    await api('/question-bank/' + id, { method: 'DELETE' });
    questions.reload();
  });

  const list = questions.data.filter(x => !search || (x.text + ' ' + x.topic + ' ' + x.subject).toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader title="Ngân hàng câu hỏi" subtitle="Lưu, phân loại và tìm kiếm câu hỏi theo môn, khối lớp và chủ đề." />
      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <input className={field} placeholder="Môn học" value={q.subject} onChange={set('subject')} />
          <input className={field} placeholder="Khối lớp" value={q.grade_level} onChange={set('grade_level')} />
          <input className={field} placeholder="Chủ đề" value={q.topic} onChange={set('topic')} />
          <select className={field} value={q.difficulty} onChange={set('difficulty')}>
            <option value="recognition">Nhận biết</option>
            <option value="comprehension">Thông hiểu</option>
            <option value="application">Vận dụng</option>
          </select>
          <select className={field} value={q.type} onChange={set('type')}>
            <option value="mcq">Trắc nghiệm</option>
            <option value="tf">Đúng/Sai</option>
            <option value="short">Trả lời ngắn</option>
            <option value="essay">Tự luận</option>
          </select>
          <input type="number" min="0.05" step="0.05" className={field} value={q.points} onChange={set('points')} />
          <textarea className={`${field} md:col-span-3`} rows="4" placeholder="Nội dung câu hỏi" value={q.text} onChange={set('text')} />
          {q.type === 'mcq' && (
            <>
              {q.options.map((o, i) => (
                <input key={i} className={field} placeholder={'Đáp án ' + String.fromCharCode(65 + i)} value={o}
                  onChange={e => setQ(v => ({ ...v, options: v.options.map((x, k) => k === i ? e.target.value : x) }))} />
              ))}
              <select className={field} value={q.answer} onChange={set('answer')}>
                <option value="">Chọn đáp án đúng</option>
                <option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option>
              </select>
            </>
          )}
          {q.type === 'short' && <input className={field} placeholder="Đáp án" value={q.answer} onChange={set('answer')} />}
          {q.type === 'essay' && <textarea className={`${field} md:col-span-2`} rows="3" placeholder="Đáp án/hướng dẫn mẫu" value={q.answer} onChange={set('answer')} />}
        </div>
        <Btn className="mt-4" onClick={save}>Lưu câu hỏi</Btn>
      </Card>
      <Card>
        <input className={`${field} max-w-sm`} placeholder="Tìm câu hỏi..." value={search} onChange={e => setSearch(e.target.value)} />
        <div className="mt-4 divide-y divide-slate-100">
          {list.map(x => (
            <div key={x.id} className="py-3">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="text-xs text-slate-500">{x.subject} · {x.grade_level || 'Chưa đặt khối'} · {x.topic || 'Chưa đặt chủ đề'} · #{x.id}</div>
                  <div className="mt-1 text-sm font-medium text-slate-800">{x.text}</div>
                </div>
                <Btn variant="danger" className="!px-3 !py-1.5" onClick={() => remove(x.id)}>Xoá</Btn>
              </div>
            </div>
          ))}
          {list.length === 0 && <div className="py-8 text-center text-sm text-slate-500">Chưa có câu hỏi phù hợp.</div>}
        </div>
      </Card>
    </div>
  );
}
