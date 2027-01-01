/**
 * Service states come from the health report. An unconfigured R2 binding is
 * neutral and never presented as a working backup service.
 */
import type { ReactNode } from 'react';
import {
  CircleAlert, CircleCheck, CircleDashed, CircleX, Clock3, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { BackupRecord, HealthReport } from '../../../shared/types';
import { Badge, Card } from '../../components/ui/primitives';
import { formatRelative } from '../../lib/format';

const SERVICES = {
  HEALTHY: { tone: 'success', icon: CircleCheck, label: 'Healthy' },
  DEGRADED: { tone: 'warning', icon: CircleAlert, label: 'Degraded' },
  DOWN: { tone: 'danger', icon: CircleX, label: 'Down' },
  NOT_CONFIGURED: { tone: 'neutral', icon: CircleDashed, label: 'Not configured' },
} as const;

const BACKUPS = {
  SUCCESS: { tone: 'success', icon: CircleCheck, label: 'Success' },
  IN_PROGRESS: { tone: 'info', icon: Clock3, label: 'Running' },
  FAILURE: { tone: 'danger', icon: CircleX, label: 'Failed' },
} as const;

export function BackupBadge({ status }: { status: BackupRecord['status'] }) {
  const { tone, icon: Icon, label } = BACKUPS[status];
  return (
    <Badge tone={tone}>
      <Icon aria-hidden size={13} />
      {label}
    </Badge>
  );
}

export function LastBackup({ report }: { report: HealthReport }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] font-semibold">
        {report.lastBackupAt ? formatRelative(report.lastBackupAt) : 'Never'}
      </span>
      {report.lastBackupStatus
        ? <BackupBadge status={report.lastBackupStatus} />
        : <span className="text-[12px] text-[var(--text-3)]">No backup recorded</span>}
    </div>
  );
}

export function ServiceRow({
  title,
  status,
  detail,
  icon: Icon,
}: {
  title: string;
  status: HealthReport['r2'];
  detail: string;
  icon: LucideIcon;
}) {
  const { tone, icon: State, label } = SERVICES[status];
  return (
    <div className="flex items-center gap-2 py-3.5 sm:gap-3">
      <span className="hidden min-[365px]:grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-[var(--surface-2)] text-[var(--text-2)]">
        <Icon aria-hidden size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[12px] text-[var(--text-3)]">{detail}</p>
      </div>
      <Badge tone={tone}>
        <State aria-hidden size={13} />
        {label}
      </Badge>
    </div>
  );
}

export function CapacityCard({
  used,
  max,
  action,
  compact = false,
}: {
  used: number;
  max: number;
  action?: ReactNode;
  compact?: boolean;
}) {
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  const nearLimit = used >= max;
  const availability = nearLimit
    ? 'At capacity. Sign-up is closed.'
    : `${max - used} slot${max - used === 1 ? '' : 's'} remaining`;
  const color = nearLimit ? 'var(--warning)' : 'var(--accent)';

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
        <div className="flex flex-1 items-center gap-2.5">
          <UsersRound size={18} aria-hidden style={{ color }} />
          <h2 className="whitespace-nowrap text-[17px]">User Capacity</h2>
        </div>
        <p className="num text-[18px]">
          {used} <span className="text-[14px] text-[var(--text-3)]">/ {max}</span>
        </p>
        <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-3)] sm:w-[20%]">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: pct + '%', background: color }} />
        </div>
        <p className="text-[12px]" style={{ color: nearLimit ? color : 'var(--text-3)' }}>
          {availability}
        </p>
      </div>
    );
  }

  return (
    <Card className="card-hero flex flex-wrap items-center gap-4 sm:gap-5">
      <div
        className="relative grid h-[78px] w-[78px] shrink-0 place-items-center sm:h-[88px] sm:w-[88px]"
        style={{ color }}
        aria-hidden
      >
        <svg viewBox="0 0 84 84" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="7">
          <circle cx="42" cy="42" r="37" stroke="var(--surface-3)" />
          {pct > 0 && (
            <circle
              cx="42" cy="42" r="37" pathLength="100" stroke="currentColor"
              strokeLinecap="round" strokeDasharray={pct + ' 100'}
            />
          )}
        </svg>
        <UsersRound size={26} strokeWidth={1.75} />
      </div>
      <div className="min-w-[146px] flex-1">
        <h2 className="text-[17px] font-semibold leading-tight">User Capacity</h2>
        <p className="num mt-1 text-[26px] leading-tight">
          {used}
          <span className="text-[17px] text-[var(--text-3)]"> / {max}</span>
        </p>
        <p className={'mt-1 text-[12px] ' + (nearLimit ? 'text-[var(--warning)]' : 'text-[var(--text-3)]')}>
          {availability}
        </p>
      </div>
      {action}
    </Card>
  );
}
