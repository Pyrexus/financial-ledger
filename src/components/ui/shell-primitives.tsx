import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { initials } from '../../lib/format';

type Tone = 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

function tint(tone: Tone) {
  return tone === 'neutral'
    ? { color: 'var(--text-2)', background: 'var(--surface-2)' }
    : { color: 'var(--' + tone + ')', background: 'var(--' + tone + '-soft)' };
}

export function ElevatedCard({ children, className, tone, padded = true }: {
  children: ReactNode;
  className?: string;
  tone?: 'hero' | 'default';
  padded?: boolean;
}) {
  return <div className={cn('card', tone === 'hero' && 'card-hero', padded && 'p-4 sm:p-5', className)}>{children}</div>;
}

export function IconChip({ children, tone = 'accent', size = 'md', className }: {
  children: ReactNode;
  tone?: Tone;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <span aria-hidden style={tint(tone)} className={cn(
      'inline-grid place-items-center shrink-0 rounded-xl',
      size === 'md' ? 'h-10 w-10' : 'h-8 w-8 rounded-[10px]',
      className,
    )}>
      {children}
    </span>
  );
}

export function StatCard({ label, value, caption, icon, tone = 'accent', hero, delta, className }: {
  label: string;
  value: ReactNode;
  caption?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hero?: boolean;
  delta?: number | null;
  className?: string;
}) {
  return (
    <ElevatedCard tone={hero ? 'hero' : 'default'} className={cn('stat', className)}>
      <div className="flex items-center gap-2.5">
        {icon && <IconChip tone={tone} size="sm">{icon}</IconChip>}
        <p className="text-[13px] font-medium text-content-2 leading-tight">{label}</p>
      </div>
      <div className="stat-value num">{value}</div>
      {(caption || delta != null) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-xs text-content-3">
          {typeof delta === 'number' && Number.isFinite(delta) && (
            <span className={cn('inline-flex items-center font-semibold', delta > 0 && 'text-success', delta < 0 && 'text-danger')}>
              {delta > 0 && <ArrowUpRight size={14} aria-label="Up" />}
              {delta < 0 && <ArrowDownRight size={14} aria-label="Down" />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
          {caption}
        </div>
      )}
    </ElevatedCard>
  );
}

export function PageHeader({ title, subtitle, actions, className }: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('page-heading', className)}>
      <div className="min-w-0">
        <h1>{title}</h1>
        {subtitle && <div className="page-subtitle">{subtitle}</div>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function StatusBadge({ children, tone = 'neutral', icon, className, title }: {
  children: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold leading-none whitespace-nowrap', className)}
      style={tint(tone)}
    >
      {icon}
      {children}
    </span>
  );
}

/** Stable colors make it easy to scan for the same name across views. */
export function AvatarChip({ name, email, size = 'md', className }: {
  name?: string | null;
  email?: string | null;
  size?: 'sm' | 'md' | 'lg' | number;
  className?: string;
}) {
  const label = name || email || '?';
  const index = Array.from(label).reduce((n, c) => (n + c.charCodeAt(0)) % 5, 0);
  const color = ['var(--accent)', 'var(--info)', 'var(--chart-4)', 'var(--warning)', 'var(--danger)'][index];
  const dim = typeof size === 'number' ? size : size === 'lg' ? 46 : size === 'md' ? 36 : 30;
  return (
    <span
      className={cn('avatar', className)}
      style={{ '--avatar-tint': color, height: dim, width: dim, fontSize: Math.max(10, dim * .345) } as React.CSSProperties}
      aria-hidden
    >
      {initials(label)}
    </span>
  );
}
