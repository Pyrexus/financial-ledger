/**
 * Owner overview: health at a glance + database statistics (11 s4 + s6).
 */
import { useState } from 'react';
import {
  ArrowRight, BookOpen, CalendarDays, CircleAlert, Cloud, Database, FileClock,
  Gauge, HardDrive, RefreshCw, Server, ShieldCheck, UsersRound, ContactRound, type LucideIcon,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { HealthReport, OwnerStats } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { Button, Card, SectionTitle, Skeleton } from '../../components/ui/primitives';
import { useToast } from '../../components/ui/overlays';
import { apiGet, apiPost } from '../../lib/api';
import { formatBytes, formatNumber, formatRelative } from '../../lib/format';
import { CapacityCard, LastBackup, ServiceRow } from './HealthCard';
import { LoadingRows, QueryNotice } from './OwnerUI';

export function OwnerOverview() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();

  const health = useQuery({
    queryKey: ['owner', 'health'],
    queryFn: () => apiGet<HealthReport>('/api/owner/health'),
    refetchInterval: 60_000,
  });

  const stats = useQuery({
    queryKey: ['owner', 'stats'],
    queryFn: () => apiGet<OwnerStats>('/api/owner/stats'),
  });

  const [checking, setChecking] = useState(false);
  const runCheck = async () => {
    setChecking(true);
    try {
      await apiPost('/api/owner/health/ping');
      await qc.invalidateQueries({ queryKey: ['owner', 'health'] });
      toast({ title: 'Health check complete', tone: 'success' });
    } catch {
      toast({ title: 'Health check failed', tone: 'danger' });
    } finally {
      setChecking(false);
    }
  };

  const h = health.data;
  const s = stats.data;

  return (
    <Page
      title="System Overview"
      subtitle={h ? `Last checked ${formatRelative(h.checkedAt)}` : undefined}
      actions={
        <Button variant="secondary" loading={checking || health.isFetching} onClick={() => void runCheck()}>
          {!checking && !health.isFetching && <RefreshCw aria-hidden size={16} />}
          Run health check
        </Button>
      }
    >
      <QueryNotice query={health} resource="service health" />
      {health.isLoading ? (
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <Card><LoadingRows /></Card>
          <Card><LoadingRows /></Card>
        </div>
      ) : h ? (
        <div className="mb-5 grid gap-4 lg:grid-cols-2 lg:gap-5">
          <Card>
            <SectionTitle title="Service Health" />
            <div className="-my-2 divide-y divide-[var(--border)]">
              <ServiceRow icon={Server} title="Worker" status={h.worker} detail="Request handling" />
              <ServiceRow icon={Database} title="D1 Database" status={h.d1} detail={`${h.dbLatencyMs} ms ping`} />
              <ServiceRow
                icon={Cloud}
                title="R2 Backups"
                status={h.r2}
                detail={h.r2 === 'NOT_CONFIGURED' ? 'No bucket bound' : 'Object storage'}
              />
              <ServiceRow icon={ShieldCheck} title="Authentication" status={h.auth} detail="Sessions and hashing" />
            </div>
          </Card>

          <div className="grid gap-4 lg:gap-5">
            <CapacityCard
              used={h.userCount}
              max={h.maxUsers}
              action={
                <Button size="sm" variant="subtle" onClick={() => navigate('/owner/users')}>
                  Manage users
                  <ArrowRight aria-hidden size={15} />
                </Button>
              }
            />
            <Card className="flex flex-col justify-center gap-4">
              <div className="grid grid-cols-2 divide-x divide-[var(--border)]">
                <div className="pr-3">
                  <MetricLabel icon={Gauge} label="DB latency" />
                  <p className="num mt-1.5 text-[23px] leading-tight">
                    {h.dbLatencyMs}
                    <span className="text-[15px] text-[var(--text-3)]"> ms</span>
                  </p>
                </div>
                <div className="pl-4 sm:pl-6">
                  <MetricLabel icon={CircleAlert} label="Sync errors" />
                  <p className="num mt-1.5 text-[23px] leading-tight" style={{ color: h.syncErrorCount > 0 ? 'var(--warning)' : 'var(--text-1)' }}>
                    {formatNumber(h.syncErrorCount)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[var(--text-3)]">Rejected operations</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
                <MetricLabel icon={Cloud} label="Last backup" />
                <LastBackup report={h} />
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      <Card>
        <SectionTitle title="Database Statistics" subtitle="Across all users" />
        <QueryNotice query={stats} resource="database statistics" />
        {stats.isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}
          </div>
        ) : s ? (
          <dl className="grid grid-cols-2 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
            <StatLine icon={UsersRound} label="Total users" value={formatNumber(s.totalUsers)} sub={`${s.activeUsers} active`} />
            <StatLine icon={BookOpen} label="Transactions" value={formatNumber(s.totalTransactions)} />
            <StatLine icon={ContactRound} label="Customers" value={formatNumber(s.totalCustomers)} />
            <StatLine icon={CalendarDays} label="Ledger days" value={formatNumber(s.totalLedgerDays)} />
            <StatLine icon={FileClock} label="Audit entries" value={formatNumber(s.totalAuditEntries)} sub="Retained" />
            <StatLine icon={HardDrive} label="Storage" value={formatBytes(s.storageEstimateBytes)} sub="Estimated" />
          </dl>
        ) : null}
      </Card>
    </Page>
  );
}

function MetricLabel({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-2)]">
      <Icon aria-hidden size={16} className="shrink-0 text-[var(--accent)]" />
      {label}
    </span>
  );
}

function StatLine({ icon, label, value, sub }: { icon: LucideIcon; label: string; value: string; sub?: string }) {
  return (
    <div className="owner-stat min-w-0">
      <dt><MetricLabel icon={icon} label={label} /></dt>
      <dd className="num mt-2 text-[21px] leading-tight [overflow-wrap:anywhere]">{value}</dd>
      {sub && <dd className="mt-1 text-[12px] text-[var(--text-3)]">{sub}</dd>}
    </div>
  );
}
