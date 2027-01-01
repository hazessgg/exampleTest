import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Btn, Card, Field, PageHeader, action, field, toast, useAsync } from '../components/ui';

const blankQuestion = () => ({ type: 'mcq', text: '', points: 1, options: ['', '', '', ''], answer: '', statements: ['', '', '', ''], tfAnswers: [false, false, false, false], sample: '', rubric: [] });

export default function ManualExamPage() {
  const nav = useNavigate();
  const classes = useAsync(() => api('/classes'), []);
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [duration, setDuration] = useState(45);
  const [questions, setQuestions] = useState([blankQuestion()]);
  const [saving, setSaving] = useState(false);
  const update = (index, patch) => setQuestions(q => q.map((x, i) => i === index ? { ...x, ...patch } : x));
  const save = () => action(async () => {
    if (!title.trim()) throw new Error('Nhập tên đề');
    setSaving(true);
    try {
      const r = await api('/exams/manual', { method: 'POST', body: { title, class_id: classId, duration, bank: questions } });
      toast('Đã lưu đề');
      nav('/exams/' + r.id);
    } finally {
      setSaving(false);
    }
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Tạo đề thủ công" subtitle="Soạn đề dạng tài liệu: nhập câu hỏi, khoanh đáp án và thêm tự luận." />
      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Tên đề"><input className={field} value={title} onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="Lớp">
            <select className={field} value={classId} onChange={e => setClassId(e.target.value)}>
              <option value="">Chọn lớp</option>
              {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Thời gian (phút)"><input type="number" min="1" className={field} value={duration} onChange={e => setDuration(e.target.value)} /></Field>
        </div>
      </Card>
      <div className="space-y-4">
        {questions.map((q, i) => (
          <Card key={i}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900">Câu {i + 1}</span>
              <select className={`${field} max-w-xs`} value={q.type} onChange={e => update(i, { type: e.target.value })}>
                <option value="mcq">Trắc nghiệm A-D</option>
                <option value="tf">Đúng/Sai</option>
                <option value="short">Trả lời ngắn</option>
                <option value="essay">Tự luận</option>
              </select>
              <input type="number" min="0.05" step="0.05" className={`${field} w-24`} value={q.points} onChange={e => update(i, { points: e.target.value })} />
              <Btn variant="danger" className="ml-auto !px-3 !py-1.5" disabled={questions.length === 1} onClick={() => setQuestions(x => x.filter((_, k) => k !== i))}>Xóa</Btn>
            </div>
            <textarea className={`${field} mt-4`} rows="3" placeholder="Nội dung câu hỏi" value={q.text} onChange={e => update(i, { text: e.target.value })} />
            {q.type === 'mcq' && (
              <div className="mt-4 space-y-2">
                {q.options.map((o, k) => (
                  <label key={k} className={`flex items-center gap-3 rounded-xl border p-3 ${String(q.answer) === String(k) ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                    <input type="radio" name={`answer-${i}`} checked={String(q.answer) === String(k)} onChange={() => update(i, { answer: k })} />
                    <b>{'ABCD'[k]}.</b>
                    <input className="min-w-0 flex-1 border-0 bg-transparent outline-none" value={o} placeholder={`Đáp án ${'ABCD'[k]}`} onChange={e => update(i, { options: q.options.map((x, n) => n === k ? e.target.value : x) })} />
                  </label>
                ))}
              </div>
            )}
            {q.type === 'tf' && (
              <div className="mt-4 space-y-2">
                {q.statements.map((s, k) => (
                  <div key={k} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_auto]">
                    <input className={field} value={s} placeholder={`Ý ${'abcd'[k]}`} onChange={e => update(i, { statements: q.statements.map((x, n) => n === k ? e.target.value : x) })} />
                    <select className={field} value={q.tfAnswers[k] ? 'Đúng' : 'Sai'} onChange={e => update(i, { tfAnswers: q.tfAnswers.map((x, n) => n === k ? e.target.value === 'Đúng' : x) })}>
                      <option>Sai</option><option>Đúng</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
            {q.type === 'short' && <input className={`${field} mt-4`} placeholder="Đáp án" value={q.answer} onChange={e => update(i, { answer: e.target.value })} />}
            {q.type === 'essay' && <textarea className={`${field} mt-4`} rows="4" placeholder="Đáp án/hướng dẫn mẫu" value={q.sample} onChange={e => update(i, { sample: e.target.value })} />}
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn variant="soft" onClick={() => setQuestions(q => [...q, blankQuestion()])}>+ Thêm câu hỏi</Btn>
        <Btn onClick={save} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu đề'}</Btn>
      </div>
    </div>
  );
}
