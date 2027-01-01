import { useEffect, useState } from 'react';
import { STATUS_LABEL, STATUS_TONE } from '../api';

export const field =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export function useAsync(fn, deps = []) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    let alive = true;
    setState(s => ({ ...s, loading: s.data === null, error: null }));
    fn()
      .then(data => alive && setState({ loading: false, data, error: null }))
      .catch(e => alive && setState(s => ({ loading: false, data: s.data, error: e.message })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, version: tick, reload: () => setTick(t => t + 1) };
}

export function toast(message, kind = 'ok') {
  window.dispatchEvent(new CustomEvent('app-toast', { detail: { message, kind, id: Date.now() + Math.random() } }));
}

export async function action(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    toast(e.message, 'error');
  }
}

export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = e => {
      const t = e.detail;
      setItems(xs => [...xs, t]);
      setTimeout(() => setItems(xs => xs.filter(x => x.id !== t.id)), 3800);
    };
    window.addEventListener('app-toast', on);
    return () => window.removeEventListener('app-toast', on);
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2">
      {items.map(t => (
        <div key={t.id} className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium text-white shadow-card ${t.kind === 'error' ? 'bg-rose-600' : 'bg-slate-900'}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function Card({ className = '', children }) {
  return <div className={`rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-100 ${className}`}>{children}</div>;
}

const BTN = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  ghost: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100'
};

export function Btn({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BTN[variant]} ${className}`}
      {...props}
    />
  );
}

const TONE = {
  amber: 'bg-amber-50 text-amber-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  rose: 'bg-rose-50 text-rose-700',
  brand: 'bg-brand-50 text-brand-700',
  slate: 'bg-slate-100 text-slate-600'
};

export function Badge({ tone = 'slate', children }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[tone]}`}>{children}</span>;
}

export function StatusBadge({ status }) {
  if (!status) return null;
  return <Badge tone={STATUS_TONE[status] || 'slate'}>{STATUS_LABEL[status] || status}</Badge>;
}

export function Stat({ label, value }) {
  return (
    <Card>
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-2 text-3xl font-bold text-slate-900">{value}</div>
    </Card>
  );
}

export function Field({ label, children }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold text-slate-500">{label}</div>
      {children}
    </div>
  );
}

export function PageHeader({ back, title, subtitle, actions }) {
  return (
    <div>
      {back && <div className="mb-2">{back}</div>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200 ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-5" aria-label="Đang tải">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-40 w-full" />
      <div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-28" />)}</div>
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <Card className="text-center">
      <div className="font-semibold text-rose-600">{message}</div>
      {onRetry && <Btn variant="ghost" className="mt-4" onClick={onRetry}>Thử lại</Btn>}
    </Card>
  );
}

export function Empty({ title, children }) {
  return (
    <Card className="py-12 text-center">
      <div className="font-semibold text-slate-700">{title}</div>
      {children && <p className="mt-1 text-sm text-slate-500">{children}</p>}
    </Card>
  );
}
