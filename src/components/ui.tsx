import React from 'react';
import { Link } from 'react-router-dom';

export function money(value: number | string | null | undefined) {
  const amount = Number(value || 0);
  return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function statusBadge(status: string) {
  const normalized = (status || '').toLowerCase();
  if (['completed', 'approved', 'active', 'verified', 'resolved', 'sent'].includes(normalized)) return 'badge badge-success';
  if (['pending', 'open', 'unverified'].includes(normalized)) return 'badge badge-warning';
  if (['rejected', 'suspended', 'failed', 'closed'].includes(normalized)) return 'badge badge-danger';
  return 'badge badge-neutral';
}

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5">
      <img src="/logo.svg" alt="" className="h-8 w-8" />
      <span className="font-display text-lg text-white">Nexus Edge</span>
    </Link>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl text-white sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div>}
    </div>
  );
}

export function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel px-4 py-4">
      <p className="text-[0.68rem] uppercase tracking-[0.12em] text-slate-400">{label}</p>
      <p className="num mt-2 text-2xl text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Alert({ tone, children }: { tone: 'error' | 'success' | 'warning' | 'info'; children: React.ReactNode }) {
  return <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-slate-400">{children}</div>;
}

export function AuthFrame({
  kicker,
  title,
  subtitle,
  children,
  footer,
}: {
  kicker: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-nexus-dark lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(22rem,1fr)]">
      <aside className="hidden border-r border-nexus-line lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Brand />
        <div className="max-w-md">
          <figure className="relative mb-8 aspect-[4/3] overflow-hidden rounded-xl">
            <img src="/photos/chart-screen.jpg" alt="A monitor showing a candlestick trading chart" className="frame-photo" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101c30] via-[#101c30]/55 to-transparent" />
            <div className="on-photo absolute inset-x-0 bottom-0 z-[1] p-5">
              <p className="photo-kicker text-xs uppercase tracking-[0.18em]">{kicker}</p>
              <p className="mt-3 font-display text-3xl leading-tight">Capital. Connected to opportunity.</p>
              <p className="photo-muted mt-3 text-sm leading-relaxed">
                Your portfolio, investment activity, and account information, brought together in one place.
              </p>
            </div>
          </figure>
        </div>
        <p className="text-xs text-slate-500">Nexus Edge · Your investment account</p>
      </aside>
      <main className="flex items-center justify-center px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
        <div className="w-full max-w-xl">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <h1 className="text-3xl text-white">{title}</h1>
          <p className="mt-2 text-sm text-slate-400">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-sm text-slate-400">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
