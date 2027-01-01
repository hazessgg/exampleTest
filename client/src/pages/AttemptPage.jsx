import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, fmtDate, session, TYPE_LABEL } from '../api';
import { Btn, Card, ErrorBox, Loading, PageHeader, StatusBadge, action, useAsync } from '../components/ui';

const letter = k => String.fromCharCode(65 + k);

export default function AttemptPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const a = useAsync(() => api('/attempts/' + id), [id]);
  const events = useAsync(() => api('/attempts/' + id + '/events'), [id]);
  const teacher = session.user?.role === 'teacher';
  const status = a.data?.status;

  // Đang chấm bằng AI thì tự làm mới sau 6 giây
  useEffect(() => {
    if (status !== 'grading') return;
    const t = setTimeout(a.reload, 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, a.version]);

  if (a.loading || (teacher && events.loading)) return <Loading />;
  if (a.error) return <ErrorBox message={a.error} onRetry={a.reload} />;

  const d = a.data;
  const back = <button onClick={() => nav(-1)} className="text-sm text-slate-500 hover:text-brand-600">← Quay lại</button>;

  if (d.hidden) {
    return (
      <div className="space-y-6">
        {back}
        <PageHeader title={d.exam} />
        <Card>Bài đã nộp. Điểm: <b>{d.total}/10</b>. Giáo viên chưa mở xem đáp án.</Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={d.exam + (teacher ? ' — ' + d.student.name : '')}
        subtitle={`Mã đề ${d.code} · nộp ${fmtDate(d.submitted_at)}`}
        actions={
          <div className="flex items-center gap-4">
            <StatusBadge status={d.status} />
            <div className="text-right">
              <div className="text-3xl font-bold text-brand-700">{d.total}<span className="text-base text-slate-400"> /10</span></div>
              <div className="text-xs text-slate-500">{d.earned}/{d.max} điểm thô</div>
            </div>
          </div>
        }
      />

      <div key={a.version} className="space-y-4">
        {teacher && events.data?.length > 0 && (
          <Card>
            <h3 className="font-bold text-slate-900">Nhật ký giám sát minh bạch</h3>
            <p className="mt-1 text-xs text-slate-500">Các sự kiện chỉ là dữ liệu xem xét, không tự động kết luận gian lận.</p>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              {events.data.map((e, i) => (
                <div key={i} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>{e.event_type === 'tab_hidden' ? 'Rời tab' : e.event_type === 'fullscreen_exit' ? 'Thoát toàn màn hình' : 'Mất focus cửa sổ'}</span>
                  <span>{fmtDate(e.created_at)}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
        {d.items.map((it, n) => (
          <ItemCard key={n} n={n} it={it} teacher={teacher} attemptId={d.id} onSaved={a.reload} />
        ))}
      </div>
    </div>
  );
}

function ItemCard({ n, it, teacher, attemptId, onSaved }) {
  const ok = it.earned != null && it.earned >= it.max - 1e-9;
  const tone = it.earned == null ? 'amber' : ok ? 'emerald' : it.earned > 0 ? 'amber' : 'rose';
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold text-slate-900">Câu {n + 1} · {TYPE_LABEL[it.type]}</h3>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${tone === 'emerald' ? 'bg-emerald-50 text-emerald-700' : tone === 'rose' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>
          {it.earned == null ? 'Chưa chấm' : `${it.earned}/${it.max}`}
        </span>
      </div>
      <div className="qtext mt-3 text-[15px] leading-relaxed text-slate-800">{it.text}</div>

      {it.type === 'mcq' && (
        <div className="mt-4 space-y-2">
          {it.options.map((o, k) => {
            const correct = k === it.correct, chosen = k === it.answer;
            return (
              <div key={k} className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${correct ? 'border-emerald-300 bg-emerald-50' : chosen ? 'border-rose-300 bg-rose-50' : 'border-slate-200'}`}>
                <b>{letter(k)}.</b><span className="flex-1">{o}</span>
                {chosen && <span className="text-xs text-slate-500">(bạn chọn)</span>}
              </div>
            );
          })}
        </div>
      )}

      {it.type === 'tf' && (
        <div className="mt-4 space-y-2">
          {it.statements.map((s, k) => {
            const pick = (it.answer || [])[k];
            const good = pick === it.correct[k];
            return (
              <div key={k} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm">
                <span className="flex-1">{'abcd'[k]}) {s}</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>Chọn: {pick == null ? '—' : pick ? 'Đúng' : 'Sai'}</span>
                <span className="text-xs text-slate-500">Đáp án: {it.correct[k] ? 'Đúng' : 'Sai'}</span>
              </div>
            );
          })}
        </div>
      )}

      {it.type === 'short' && (
        <div className="mt-4 text-sm">Bài làm: <b>{it.answer || '—'}</b> · Đáp án: <b>{it.correct}</b></div>
      )}

      {it.type === 'essay' && <EssayBlock it={it} teacher={teacher} attemptId={attemptId} onSaved={onSaved} />}
    </Card>
  );
}

function EssayBlock({ it, teacher, attemptId, onSaved }) {
  const init = it.criteria || (it.rubric || []).map(r => ({ text: r.text, max: r.points, score: 0 }));
  const [scores, setScores] = useState(init.map(c => c.score));

  return (
    <>
      <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">Bài làm</div>
      <div className="qtext mt-1 rounded-xl bg-slate-50 p-4 text-sm">{it.answer || '(bỏ trống)'}</div>

      <div className="mt-4 space-y-2">
        {init.map((c, i) => (
          <div key={i} className="flex items-start gap-3 text-sm">
            {teacher ? (
              <input
                type="number" step="0.05" min={0} max={c.max}
                value={scores[i]}
                onChange={e => setScores(s => s.map((x, k) => (k === i ? +e.target.value : x)))}
                className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            ) : (
              <b className="w-24">{c.score}</b>
            )}
            <div className="flex-1">
              <span className="text-slate-500">/ {c.max}</span> · {c.text}
              {c.comment && <span className="text-slate-400"> — {c.comment}</span>}
            </div>
          </div>
        ))}
      </div>

      {it.feedback && <p className="mt-3 text-sm"><b>Nhận xét: </b>{it.feedback}</p>}

      {teacher && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${it.manual ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700'}`}>
            {it.manual ? 'GV đã chấm' : it.ai ? 'AI chấm' : 'Chưa chấm'}
          </span>
          <Btn variant="ghost" onClick={() => action(async () => { await api(`/attempts/${attemptId}/essay`, { method: 'PUT', body: { pos: it.pos, scores } }); onSaved(); }, 'Đã lưu điểm chấm')}>
            Lưu điểm chấm tay
          </Btn>
          <Btn variant="soft" onClick={() => action(async () => { await api(`/attempts/${attemptId}/regrade`, { method: 'POST' }); onSaved(); }, 'Đang chấm lại bằng AI')}>
            Chấm lại bằng AI
          </Btn>
        </div>
      )}

      {teacher && it.sample && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-slate-500">Đáp án mẫu</summary>
          <div className="qtext mt-2 text-sm">{it.sample}</div>
        </details>
      )}
    </>
  );
}
