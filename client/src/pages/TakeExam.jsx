import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, TYPE_LABEL } from '../api';
import { Btn, Card, Loading, toast } from '../components/ui';
import { CheckCircle2, Clock3, Send } from 'lucide-react';

const isDone = (item, a) => (item.type === 'tf' ? Array.isArray(a) && a.some(x => x != null) : a != null && a !== '');

export default function TakeExam() {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [ans, setAns] = useState({});
  const [cur, setCur] = useState(0);
  const [left, setLeft] = useState(0);
  const [saveText, setSaveText] = useState('Đã lưu');

  const ansRef = useRef({});
  const dirtyRef = useRef(false);
  const attemptRef = useRef(null);
  const deadlineRef = useRef(0);
  const submittingRef = useRef(false);
  const saveTimer = useRef(null);
  const monitorCount = useRef(0);
  const monitorState = useRef(null);

  const saveNow = useCallback(async () => {
    const att = attemptRef.current;
    if (!att || !dirtyRef.current) return;
    try {
      await api(`/attempts/${att.attempt_id}/save`, { method: 'PUT', body: { answers: ansRef.current } });
      dirtyRef.current = false;
      setSaveText('Đã lưu');
    } catch {
      setSaveText('Chưa lưu được — đang thử lại');
    }
  }, []);

  // Bắt đầu / tiếp tục bài làm
  useEffect(() => {
    let alive = true;
    api(`/exams/${id}/start`, { method: 'POST' })
      .then(r => {
        if (!alive) return;
        const local = JSON.parse(localStorage.getItem('ans_' + r.attempt_id) || 'null');
        const merged = { ...r.answers, ...(local || {}) };
        ansRef.current = merged;
        setAns(merged);
        dirtyRef.current = !!local;
        attemptRef.current = r;
        deadlineRef.current = Date.now() + r.remain * 1000;
        setLeft(r.remain);
        setD(r);
      })
      .catch(e => alive && setError(e.message));
    return () => { alive = false; };
  }, [id]);

  const submit = async auto => {
    const att = attemptRef.current;
    if (submittingRef.current || !att) return;
    const missing = att.paper.filter(it => !isDone(it, ansRef.current[it.pos])).length;
    if (!auto && !confirm(missing ? `Còn ${missing} câu chưa làm. Vẫn nộp bài?` : 'Nộp bài ngay?')) return;
    submittingRef.current = true;
    try {
      await api(`/attempts/${att.attempt_id}/submit`, { method: 'POST', body: { answers: ansRef.current } });
      localStorage.removeItem('ans_' + att.attempt_id);
      dirtyRef.current = false;
      toast(auto ? 'Hết giờ — bài đã được nộp' : 'Đã nộp bài');
      nav('/attempts/' + att.attempt_id, { replace: true });
    } catch (e) {
      submittingRef.current = false;
      toast(e.message + ' — thử nộp lại', 'error');
    }
  };

  // Đồng hồ đếm ngược theo mốc thời gian từ server
  useEffect(() => {
    if (!d) return;
    const iv = setInterval(() => {
      const s = Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(iv); submit(true); }
    }, 500);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  // Tự lưu định kỳ và cảnh báo khi rời trang lúc còn thay đổi chưa lưu
  useEffect(() => {
    const iv = setInterval(saveNow, 15000);
    const warn = e => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { clearInterval(iv); window.removeEventListener('beforeunload', warn); };
  }, [saveNow]);

  useEffect(() => { window.MathJax?.typesetPromise?.(); }, [cur, d]);

  useEffect(() => {
    if (!d?.monitoring?.enabled || !attemptRef.current) return;
    const report = type => {
      const att = attemptRef.current;
      if (!att) return;
      monitorCount.current += 1;
      api(`/attempts/${att.attempt_id}/events`, { method: 'POST', body: { type } }).catch(() => {});
      if (monitorCount.current > d.monitoring.maxTabLeaves) {
        toast(`Đã vượt giới hạn rời trang (${d.monitoring.maxTabLeaves} lần). Sự kiện được ghi lại để giáo viên xem xét.`);
      }
    };
    const visibility = () => {
      if (document.hidden) report('tab_hidden');
    };
    const fullscreen = () => {
      if (!document.fullscreenElement && monitorState.current === 'active') report('fullscreen_exit');
      monitorState.current = document.fullscreenElement ? 'active' : 'inactive';
    };
    monitorState.current = document.fullscreenElement ? 'active' : 'inactive';
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', fullscreen);
    };
  }, [d]);

  const setAnswer = (pos, value) => {
    const next = { ...ansRef.current, [pos]: value };
    ansRef.current = next;
    setAns(next);
    if (attemptRef.current) localStorage.setItem('ans_' + attemptRef.current.attempt_id, JSON.stringify(next));
    dirtyRef.current = true;
    setSaveText('Đang lưu…');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveNow, 1200);
  };

  if (error) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <div className="font-semibold text-rose-600">{error}</div>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-brand-700">← Về trang chủ</Link>
      </Card>
    );
  }
  if (!d) return <Loading />;

  const item = d.paper[cur];
  const pos = item.pos;
  const a = ans[pos];
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const letter = k => String.fromCharCode(65 + k);

  let body;
  if (item.type === 'mcq') {
    body = (
      <div className="space-y-3">
        {item.options.map((o, k) => (
          <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${a === k ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type="radio" className="mt-1" name={`q${pos}`} checked={a === k} onChange={() => setAnswer(pos, k)} />
            <span className="font-semibold">{letter(k)}.</span>
            <span className="flex-1">{o}</span>
          </label>
        ))}
      </div>
    );
  } else if (item.type === 'tf') {
    body = (
      <div className="space-y-3">
        {item.statements.map((s, k) => (
          <div key={k} className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-4">
            <span className="flex-1 text-sm">{'abcd'[k]}) {s}</span>
            {[true, false].map(v => (
              <label key={String(v)} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="radio"
                  name={`tf${pos}-${k}`}
                  checked={Array.isArray(a) && a[k] === v}
                  onChange={() => {
                    const arr = [...(Array.isArray(a) ? a : Array(item.statements.length).fill(null))];
                    arr[k] = v;
                    setAnswer(pos, arr);
                  }}
                />
                {v ? 'Đúng' : 'Sai'}
              </label>
            ))}
          </div>
        ))}
      </div>
    );
  } else if (item.type === 'short') {
    body = (
      <input className={`w-full rounded-xl border border-slate-200 px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100`} value={a || ''} placeholder="Nhập đáp án (số hoặc từ)" onChange={e => setAnswer(pos, e.target.value)} />
    );
  } else {
    body = (
      <textarea
        className="min-h-[280px] w-full rounded-xl border border-slate-200 p-4 text-[15px] leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        value={a || ''}
        placeholder="Trình bày lời giải từng bước. Viết công thức dạng $x^2$ nếu cần."
        onChange={e => setAnswer(pos, e.target.value)}
      />
    );
  }

  return (
    <div className="nbk-enter grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="border-0 shadow-elevated">
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-600">Mã đề {d.code}</div>
          <h2 className="mt-1 font-bold text-slate-900">{d.title}</h2>
          <div className={`mt-4 rounded-xl px-4 py-3 text-center font-mono text-3xl font-bold ${left < 300 ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-700'}`}>
            <Clock3 size={22} className="mx-auto mb-1" />
            {mm}:{ss}
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {d.paper.map((it, i) => (
              <button
                key={i}
                onClick={() => setCur(i)}
                className={`h-9 rounded-lg text-sm font-semibold transition ${i === cur ? 'ring-2 ring-brand-500 ring-offset-1' : ''} ${isDone(it, ans[it.pos]) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 size={14} /> {saveText}</p>
          <Btn className="mt-3 w-full" onClick={() => submit(false)}><Send size={16} /> Nộp bài</Btn>
        </Card>
      </aside>

      <Card className="p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-navy-800">Câu {cur + 1}/{d.paper.length} · {TYPE_LABEL[item.type]}</h3>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{item.points} điểm</span>
        </div>
        <div className="qtext my-5 text-[15px] leading-relaxed text-slate-800">{item.text}</div>
        {body}
        <div className="mt-8 flex justify-between gap-3">
          <Btn variant="ghost" disabled={cur === 0} onClick={() => setCur(c => c - 1)}>← Câu trước</Btn>
          <Btn variant="ghost" disabled={cur === d.paper.length - 1} onClick={() => setCur(c => c + 1)}>Câu sau →</Btn>
        </div>
      </Card>
    </div>
  );
}
