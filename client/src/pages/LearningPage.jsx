import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, action, field, useAsync } from '../components/ui';

export default function LearningPage() {
  const progress = useAsync(() => api('/learning/progress'), []);
  const [topic, setTopic] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [practice, setPractice] = useState([]);

  if (progress.loading) return <Loading />;
  if (progress.error) return <ErrorBox message={progress.error} onRetry={progress.reload} />;

  const ask = () => action(async () => {
    if (!topic.trim() || !question.trim()) throw new Error('Nhập chủ đề và câu hỏi');
    setAnswer(await api('/learning/ai-tutor', { method: 'POST', body: { topic, question } }));
  });

  const makePractice = () => action(async () => {
    if (!topic.trim()) throw new Error('Nhập chủ đề');
    const r = await api('/learning/practice', { method: 'POST', body: { topic, count: 5 } });
    setPractice(r.questions);
  });

  const s = progress.data.summary;
  return (
    <div className="space-y-6">
      <PageHeader title="Học & ôn tập" subtitle="Theo dõi tiến độ và dùng AI để giải thích kiến thức theo chủ đề." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Khóa học đã tham gia', s.enrolledCourses],
          ['Bài học hoàn thành', s.completedLessons],
          ['Bài thi đã nộp', s.submittedAttempts],
          ['Điểm trung bình', s.averageScore ?? '—']
        ].map(([label, value]) => (
          <Card key={label}>
            <div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{value}</div>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="font-bold text-slate-900">Gia sư AI theo chủ đề</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <input className={field} placeholder="Chủ đề, ví dụ: Dao động điều hòa" value={topic} onChange={e => setTopic(e.target.value)} />
          <input className={field} placeholder="Câu hỏi cần giải thích" value={question} onChange={e => setQuestion(e.target.value)} />
        </div>
        <div className="mt-4 flex gap-2">
          <Btn onClick={ask}>Giải thích</Btn>
          <Btn variant="soft" onClick={makePractice}>Tạo 5 câu luyện tập</Btn>
        </div>
        {answer && (
          <div className="mt-5 space-y-3 rounded-xl bg-brand-50 p-5 text-sm text-slate-700">
            <p className="whitespace-pre-wrap">{answer.explanation}</p>
            {answer.steps.length > 0 && <ol className="list-decimal space-y-1 pl-5">{answer.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>}
            {answer.example && <p><b>Ví dụ:</b> {answer.example}</p>}
            {answer.checkQuestion && <p><b>Tự kiểm tra:</b> {answer.checkQuestion}</p>}
          </div>
        )}
      </Card>

      {practice.length > 0 && (
        <Card>
          <h2 className="font-bold text-slate-900">Câu luyện tập</h2>
          <div className="mt-4 space-y-4">
            {practice.map((p, i) => (
              <details key={i} className="rounded-xl border border-slate-200 p-4">
                <summary className="cursor-pointer font-medium text-slate-800">{i + 1}. {p.text}</summary>
                <div className="mt-3 space-y-2 text-sm">
                  {p.options.map((o, k) => <div key={k}>• {o}</div>)}
                  <div className="rounded-lg bg-emerald-50 p-3"><b>Đáp án:</b> {p.answer}<br />{p.explanation}</div>
                </div>
              </details>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
