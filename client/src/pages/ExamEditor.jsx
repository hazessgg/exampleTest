import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, TYPE_LABEL } from '../api';
import { Badge, Btn, Card, ErrorBox, Field, Loading, PageHeader, action, field, toast, useAsync } from '../components/ui';

const clone = x => JSON.parse(JSON.stringify(x));
const letter = k => String.fromCharCode(65 + k);
const dropGuessWarn = q => (q.warn || []).filter(w => !/AI đề xuất/.test(w));

export default function ExamEditor() {
  const { id } = useParams();
  const exam = useAsync(() => api('/exams/' + id), [id]);
  const classes = useAsync(() => api('/classes'), []);
  if (exam.loading || classes.loading) return <Loading />;
  if (exam.error) return <ErrorBox message={exam.error} onRetry={exam.reload} />;
  return <Editor key={`${id}-${exam.version}`} initial={exam.data} classes={classes.data} reload={exam.reload} />;
}

function Editor({ initial, classes, reload }) {
  const nav = useNavigate();
  const [title, setTitle] = useState(initial.title);
  const [duration, setDuration] = useState(initial.duration_min);
  const [classId, setClassId] = useState(initial.class_id || '');
  const [showResult, setShowResult] = useState(!!initial.show_result);
  const [opensAt, setOpensAt] = useState(initial.opens_at ? initial.opens_at.slice(0, 16) : '');
  const [closesAt, setClosesAt] = useState(initial.closes_at ? initial.closes_at.slice(0, 16) : '');
  const [maxAttempts, setMaxAttempts] = useState(initial.max_attempts || 1);
  const [monitoring, setMonitoring] = useState(!!initial.monitoring_enabled);
  const [maxLeaves, setMaxLeaves] = useState(initial.max_tab_leaves || 3);
  const [bank, setBank] = useState(initial.bank || []);
  const [variantCount, setVariantCount] = useState(Math.max(initial.variants.length, 4));
  const [suggest, setSuggest] = useState(null);
  const published = initial.status === 'published';
  const warns = bank.filter(q => q.warn?.length).length;
  const aiGuesses = bank.filter(q => q.aiGuess).length;

  useEffect(() => { window.MathJax?.typesetPromise?.(); }, []);

  const updateQ = (i, patch) => setBank(b => b.map((q, k) => (k === i ? { ...q, ...patch } : q)));

  const saveWith = (b = bank) =>
    api('/exams/' + initial.id, {
      method: 'PUT',
      body: {
        title, duration_min: duration, class_id: classId || null, show_result: showResult ? 1 : 0, bank: b,
        opens_at: opensAt || null, closes_at: closesAt || null, max_attempts: maxAttempts,
        monitoring_enabled: monitoring, max_tab_leaves: maxLeaves
      }
    });

  const save = () => action(async () => {
    const r = await saveWith();
    if (r.variantsReset) { toast('Đã lưu. Nội dung đề đổi nên cần tạo lại mã đề'); reload(); }
    else toast('Đã lưu');
  });

  const togglePublish = () => action(async () => {
    await saveWith();
    await api(`/exams/${initial.id}/publish`, { method: 'POST', body: { publish: !published } });
    toast(published ? 'Đã thu hồi về nháp' : 'Đã công bố bài thi');
    reload();
  });

  const createVariants = () => action(async () => {
    await saveWith();
    const r = await api(`/exams/${initial.id}/variants`, { method: 'POST', body: { count: +variantCount } });
    toast(r.note || `Đã tạo ${r.created} mã đề không trùng`);
    reload();
  });

  const aiAnswers = () => action(async () => {
    await saveWith();
    const r = await api(`/exams/${initial.id}/ai-answers`, { method: 'POST' });
    toast(`Tìm thấy ${r.found} đáp án trong file, AI giải ${r.guessed} câu (cần xác nhận)` + (r.left ? `, còn ${r.left} câu chưa có` : ''));
    reload();
  });

  const aiRubric = () => action(async () => {
    await saveWith();
    const r = await api(`/exams/${initial.id}/ai-rubric`, { method: 'POST' });
    toast('AI đã tạo thang điểm cho ' + r.updated + ' câu');
    reload();
  });

  const askFormat = () => action(async () => {
    await saveWith();
    const r = await api(`/exams/${initial.id}/ai-format`, { method: 'POST' });
    if (!r.changes.length) throw new Error('Không tìm thấy công thức nào cần chuẩn hoá');
    setSuggest(r.changes.map(c => ({ ...c, checked: true })));
  });

  const applyFormat = () => action(async () => {
    const nb = clone(bank);
    suggest.forEach(c => {
      if (!c.checked) return;
      const q = nb[c.qi];
      if (c.field === 'text') q.text = c.after;
      else if (c.field === 'sample') q.sample = c.after;
      else if (c.field === 'o') q.options[c.k] = c.after;
      else q.statements[c.k] = c.after;
    });
    setBank(nb);
    setSuggest(null);
    await saveWith(nb);
    toast('Đã áp dụng chuẩn hoá công thức');
  });

  const remove = () => {
    if (!confirm('Xoá đề và toàn bộ bài làm?')) return;
    action(async () => {
      await api('/exams/' + initial.id, { method: 'DELETE' });
      nav('/');
    }, 'Đã xoá đề');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={<Link to="/" className="text-sm text-slate-500 hover:text-brand-600">← Tổng quan</Link>}
        title={initial.title}
        actions={<Badge tone={published ? 'emerald' : 'amber'}>{published ? 'Đang mở' : 'Nháp'}</Badge>}
      />

      <Card>
        <div className="grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <Field label="Tên bài kiểm tra"><input className={field} value={title} onChange={e => setTitle(e.target.value)} /></Field>
          </div>
          <Field label="Thời gian (phút)"><input type="number" className={field} value={duration} onChange={e => setDuration(e.target.value)} /></Field>
          <Field label="Lớp">
            <select className={field} value={classId} onChange={e => setClassId(e.target.value)}>
              <option value="">— Chọn lớp —</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <Field label="Mở đề lúc">
            <input type="datetime-local" className={field} value={opensAt} onChange={e => setOpensAt(e.target.value)} />
          </Field>
          <Field label="Đóng đề lúc">
            <input type="datetime-local" className={field} value={closesAt} onChange={e => setClosesAt(e.target.value)} />
          </Field>
          <Field label="Số lần làm bài">
            <input type="number" min="1" max="10" className={field} value={maxAttempts} onChange={e => setMaxAttempts(e.target.value)} />
          </Field>
          <Field label="Số lần rời trang cho phép">
            <input type="number" min="0" max="20" className={field} value={maxLeaves} disabled={!monitoring} onChange={e => setMaxLeaves(e.target.value)} />
          </Field>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={monitoring} onChange={e => setMonitoring(e.target.checked)} />
          Ghi nhận rời tab/toàn màn hình để giáo viên xem xét (không kết luận gian lận)
        </label>
        <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showResult} onChange={e => setShowResult(e.target.checked)} />
          Cho học sinh xem đáp án và điểm sau khi nộp
        </label>
        <div className="mt-5 flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={save}>Lưu thay đổi</Btn>
          <Btn onClick={togglePublish}>{published ? 'Thu hồi về nháp' : 'Công bố bài thi'}</Btn>
          <Link to={`/exams/${initial.id}/results`} className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">Xem kết quả</Link>
          <Btn variant="danger" onClick={remove}>Xoá đề</Btn>
        </div>
      </Card>

      <Card>
        <h3 className="font-bold text-slate-900">Mã đề & trợ lý AI</h3>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Tạo</span>
          <input type="number" min={1} max={100} className={`${field} w-24`} value={variantCount} onChange={e => setVariantCount(e.target.value)} />
          <span className="text-sm text-slate-600">mã đề</span>
          <Btn onClick={createVariants}>Tạo mã đề</Btn>
          <Btn variant="soft" onClick={aiAnswers}>AI điền đáp án còn thiếu</Btn>
          <Btn variant="soft" onClick={askFormat}>AI chuẩn hoá công thức</Btn>
          <Btn variant="soft" onClick={aiRubric}>AI tạo thang điểm tự luận</Btn>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Mã đề hiện có: {initial.variants.map(v => v.code).join(', ') || 'chưa có'}. Sửa nội dung đề sẽ xoá mã đề cũ, cần tạo lại.
        </p>
      </Card>

      {suggest && (
        <Card>
          <h3 className="font-bold text-slate-900">AI đề xuất sửa {suggest.length} chỗ. Bỏ tích chỗ chưa đúng.</h3>
          <div className="mt-4 divide-y divide-slate-100">
            {suggest.map((c, i) => (
              <label key={i} className="flex cursor-pointer gap-3 py-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={c.checked}
                  onChange={e => setSuggest(s => s.map((x, k) => (k === i ? { ...x, checked: e.target.checked } : x)))}
                />
                <div className="flex-1 text-sm">
                  <div className="text-xs text-slate-500">Câu {c.qi + 1} · {c.label}</div>
                  <div className="mt-1 whitespace-pre-wrap text-slate-400 line-through">{c.before}</div>
                  <div className="mt-1 whitespace-pre-wrap text-emerald-700">{c.after}</div>
                </div>
              </label>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Btn onClick={applyFormat}>Áp dụng các chỗ đã chọn</Btn>
            <Btn variant="ghost" onClick={() => setSuggest(null)}>Bỏ qua</Btn>
          </div>
        </Card>
      )}

      <div>
        <h2 className="mb-3 font-bold text-slate-900">
          {bank.length} câu hỏi
          {warns > 0 && <span className="ml-2 text-sm font-semibold text-amber-600">· {warns} câu cần kiểm tra</span>}
          {aiGuesses > 0 && <span className="ml-2 text-sm font-semibold text-amber-600">· {aiGuesses} đáp án AI chưa xác nhận</span>}
        </h2>
        <div className="space-y-4">
          {bank.map((q, i) => (
            <QuestionCard key={i} q={q} index={i} onChange={p => updateQ(i, p)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function QuestionCard({ q, index, onChange }) {
  const commit = patch => onChange({ ...patch, ...(q.aiGuess ? { aiGuess: false, warn: dropGuessWarn(q) } : {}) });
  const confirmGuess = () => onChange({ aiGuess: false, warn: dropGuessWarn(q) });

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-bold text-slate-900">Câu {index + 1} · {TYPE_LABEL[q.type]}</h3>
        {q.warn?.map((w, i) => <Badge key={i} tone="amber">{w}</Badge>)}
        {q.aiGuess && <Btn variant="ghost" className="!py-1.5" onClick={confirmGuess}>Xác nhận đáp án</Btn>}
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Điểm
          <input type="number" step="0.05" className={`${field} w-24`} value={q.points} onChange={e => onChange({ points: +e.target.value })} />
        </label>
      </div>

      <textarea className={field} rows={3} value={q.text} onChange={e => onChange({ text: e.target.value })} />

      {q.type === 'mcq' && (
        <>
          <div className="space-y-2">
            {q.options.map((o, k) => (
              <div key={k} className="flex items-center gap-3">
                <span className="w-6 font-bold text-slate-500">{letter(k)}.</span>
                <input
                  className={field}
                  value={o}
                  onChange={e => { const opts = [...q.options]; opts[k] = e.target.value; onChange({ options: opts }); }}
                />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-3 text-sm text-slate-600">
            Đáp án đúng
            <select className={`${field} w-40`} value={q.answer ?? ''} onChange={e => commit({ answer: e.target.value === '' ? null : +e.target.value })}>
              <option value="">— chưa có —</option>
              {q.options.map((_, k) => <option key={k} value={k}>{letter(k)}</option>)}
            </select>
          </label>
        </>
      )}

      {q.type === 'tf' && (
        <>
          <div className="space-y-2">
            {q.statements.map((s, k) => (
              <div key={k} className="flex items-center gap-3">
                <span className="w-6 font-bold text-slate-500">{'abcd'[k]})</span>
                <input
                  className={field}
                  value={s}
                  onChange={e => { const st = [...q.statements]; st[k] = e.target.value; onChange({ statements: st }); }}
                />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-3 text-sm text-slate-600">
            Đáp án các ý (Đ/S)
            <input
              className={`${field} w-40 font-mono`}
              defaultValue={(q.tfAnswers || []).map(x => (x ? 'Đ' : 'S')).join('')}
              placeholder="ĐSĐS"
              onBlur={e => {
                const t = [...e.target.value.toUpperCase()].filter(c => 'ĐSTF'.includes(c)).map(c => 'ĐT'.includes(c));
                if (t.length !== q.statements.length) { toast(`Cần đúng ${q.statements.length} ký tự Đ/S`, 'error'); return; }
                commit({ tfAnswers: t });
              }}
            />
          </label>
        </>
      )}

      {q.type === 'short' && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <label className="flex items-center gap-3">Đáp án <input className={`${field} w-56`} value={q.answer || ''} onChange={e => commit({ answer: e.target.value })} /></label>
          <label className="flex items-center gap-3">Sai số cho phép <input type="number" step="any" className={`${field} w-28`} value={q.tol || 0} onChange={e => onChange({ tol: +e.target.value })} /></label>
          <span className="text-xs text-slate-500">Nhiều đáp án chấp nhận: ngăn bằng dấu ;</span>
        </div>
      )}

      {q.type === 'essay' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-500">Đáp án / hướng dẫn mẫu</div>
            <textarea className={field} rows={5} value={q.sample || ''} onChange={e => onChange({ sample: e.target.value })} />
          </div>
          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-500">Thang điểm (mỗi dòng: nội dung | điểm)</div>
            <textarea
              className={`${field} font-mono text-xs`}
              rows={5}
              defaultValue={(q.rubric || []).map(r => `${r.text} | ${r.points}`).join('\n')}
              onBlur={e => {
                const rub = e.target.value
                  .split('\n')
                  .map(l => l.split('|'))
                  .filter(p => p[0] && p[0].trim() && +p[1] > 0)
                  .map(p => ({ text: p[0].trim(), points: +p[1] }));
                const total = Math.round(rub.reduce((s, r) => s + r.points, 0) * 100) / 100;
                onChange({ rubric: rub, ...(total ? { points: total } : {}) });
              }}
            />
          </div>
        </div>
      )}
    </Card>
  );
}
