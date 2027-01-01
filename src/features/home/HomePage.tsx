import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, CalendarDays, CalendarOff, CheckCheck, ChevronRight, Clock3,
  CloudOff, DollarSign, IndianRupee, Info, RussianRuble, TrendingUp,
} from 'lucide-react';
import { computeTotals, isBlankRow, localDateKey } from '../../../shared/business-rules';
import type {
  AnalyticsDailyPoint, AnalyticsToday, AnalyticsWindow, DayTotals, LocalTransaction,
} from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { NumberFlow } from '../../components/ui/NumberFlow';
import { Popover } from '../../components/ui/overlays';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui/primitives';
import { LoadingRows } from '../../components/ui/query-states';
import { AvatarChip, IconChip } from '../../components/ui/shell-primitives';
import { useSession } from '../../hooks/use-session';
import {
  formatDateLong, formatDateMedium, formatDelta, formatMoney, formatNumber, formatTime,
} from '../../lib/format';
import { useTodayReport, useWindowReport } from '../analytics/useReports';
import { useDaySnapshot } from '../ledger/useDaySnapshot';
import './home.css';

// The chart library stays out of the authentication and daily entry bundles.
const ExtrasPlot = lazy(() =>
  import('../analytics/charts').then(({ ExtrasPlot }) => ({ default: ExtrasPlot })),
);

export function HomePage() {
  const { db, user } = useSession();
  const today = localDateKey();
  const name = user?.displayName?.trim().split(/\s+/)[0];
  const { day, rows, pending } = useDaySnapshot(db, today);
  const [period, setPeriod] = useState<7 | 30>(7);
  const summary = useTodayReport(today);
  const history = useWindowReport(period, today);

  // An unopened day has no local record. Reading analytics avoids creating
  // a ledger (and its blank rows) just because someone visits the dashboard.
  const server = summary.data;
  const localTotals = useMemo(() => computeTotals(rows), [rows]);
  const totals = day ? localTotals : server && { ...server, rowCount: server.transactionCount };
  const off = (day?.status ?? server?.dayStatus) === 'DAY_OFF';
  const recent = useMemo(() => rows.filter((row) => !isBlankRow(row))
    .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4), [rows]);

  return (
    <Page
      title={name ? <>Welcome<span className="hidden sm:inline"> back</span>, {name}</> : 'Dashboard'}
      subtitle={<time dateTime={today}>{formatDateLong(today)}</time>}
      actions={
        <Link className="btn btn-primary btn-md home-open" to="/ledger">
          <span>Open <span className="hidden sm:inline">today’s </span>ledger</span>
          <ArrowRight size={17} aria-hidden />
        </Link>
      }
    >
      <div className="home-grid">
        {pending || (!day && summary.isLoading) ? (
          <>
            <Skeleton className="home-placeholder" />
            <Card><LoadingRows count={3} /></Card>
          </>
        ) : totals ? (
          <>
            <TodayHero totals={totals} off={off} />
            <CurrencyTotals totals={totals} server={server} days={history.data?.days} />
          </>
        ) : (
          <Card className="home-unavailable">
            <EmptyState
              icon={<CloudOff size={22} />}
              title="Today’s totals are unavailable"
              description={summary.isPaused
                ? 'This device has no saved copy of today’s ledger. Reconnect to load the totals.'
                : 'We couldn’t load today’s summary.'}
              action={!summary.isPaused && <Button onClick={() => void summary.refetch()}>Try again</Button>}
            />
          </Card>
        )}

        <Card className="home-trend">
          <div className="home-card-head">
            <h2><Link to="/analytics">Extras trend <ArrowUpRight size={17} aria-hidden /></Link></h2>
            <div className="segment" role="group" aria-label="Trend period">
              {([7, 30] as const).map((n) => (
                <button key={n} type="button" aria-pressed={period === n} onClick={() => setPeriod(n)}>
                  {n} days
                </button>
              ))}
            </div>
          </div>
          {history.isLoading ? <Skeleton className="flex-1 my-4" /> : history.data ? (
            <Trend data={history.data} period={period} />
          ) : (
            <EmptyState
              icon={history.isPaused ? <CloudOff size={20} /> : <TrendingUp size={20} />}
              title={history.isPaused ? 'Reconnect to see trends' : 'Trend unavailable'}
              action={!history.isPaused && <Button size="sm" onClick={() => void history.refetch()}>Retry</Button>}
            />
          )}
        </Card>
        <RecentActivity rows={recent} days={history.data?.days} today={today}
          loading={pending || (!recent.length && history.isLoading)} />
      </div>
    </Page>
  );
}

function TodayHero({ totals, off }: { totals: DayTotals; off: boolean }) {
  const { completedCount, pendingCount, rowCount, totalExtras } = totals;
  const pct = rowCount ? Math.round(completedCount / rowCount * 100) : 0;
  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-copy">
        <h2 id="home-hero-title"><TrendingUp size={20} aria-hidden /> Today’s extras</h2>
        <p className="home-figure"><NumberFlow value={totalExtras} currency="EXTRAS" /></p>
        <div className="home-chips">
          {off ? (
            <span><CalendarOff size={16} aria-hidden />Day Off</span>
          ) : !rowCount ? (
            <span>No orders yet</span>
          ) : (
            <>
              <span><CheckCheck size={17} aria-hidden />{formatNumber(completedCount)} of {formatNumber(rowCount)} done</span>
              {pendingCount > 0 && <span><Clock3 size={15} aria-hidden />{formatNumber(pendingCount)} pending</span>}
            </>
          )}
        </div>
      </div>
      {rowCount > 0 && (
        <div className="home-ring" role="progressbar" aria-label="Orders completed" aria-valuenow={pct}>
          <svg viewBox="0 0 120 120" fill="none" strokeWidth="7" aria-hidden>
            <circle cx="60" cy="60" r="54" stroke="rgba(255,255,255,.19)" />
            {pct > 0 && <circle className="home-arc" cx="60" cy="60" r="54" pathLength="100"
              stroke="#86ffce" strokeDasharray="100" strokeDashoffset={100 - pct} strokeLinecap="round" />}
          </svg>
          <div><strong className="num">{pct}%</strong><span>Complete</span></div>
        </div>
      )}
    </section>
  );
}

const currencies = [
  { label: 'INR', currency: 'INR', key: 'totalInr', series: 'inr', icon: IndianRupee, tone: 'accent' },
  { label: 'USDT', currency: 'USDT', key: 'totalUsdt', series: 'usdt', icon: DollarSign, tone: 'info' },
  { label: 'Final RUB', currency: 'RUB', key: 'totalRub', series: 'rub', icon: RussianRuble, tone: 'warning' },
] as const;

function CurrencyTotals({ totals, server, days }: {
  totals: DayTotals;
  server?: AnalyticsToday;
  days?: AnalyticsDailyPoint[];
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <section className="home-currencies card" aria-labelledby="currencies-heading">
      <div className="home-card-head">
        <h2 id="currencies-heading">Today’s volume</h2>
        <Button type="button" size="icon" variant="ghost" aria-label="About today’s volume"
          aria-haspopup="dialog" aria-expanded={open} ref={button} onClick={() => setOpen(!open)}>
          <Info size={18} aria-hidden />
        </Button>
        <Popover open={open} onClose={() => setOpen(false)} anchorRef={button} label="About today’s volume">
          <div className="home-data-info">
            <h3>Today’s figures</h3>
            <p>Totals include edits saved on this device. Trends use synced entries{days && ' from the last ' + days.length + ' days'}.</p>
            {server ? (
              <p><strong>Last server summary</strong><br />
                {formatNumber(server.transactionCount)} transaction{server.transactionCount === 1 ? '' : 's'} · {server.completionPct}% complete · {server.dayStatus === 'DAY_OFF' ? 'Day Off' : 'Trading day'}
              </p>
            ) : <p>The server summary is unavailable.</p>}
          </div>
        </Popover>
      </div>
      <dl>
        {currencies.map(({ label, currency, key, series, icon: Icon, tone }) => (
          <div key={key}>
            <dt>
              <IconChip tone={tone}><Icon size={19} /></IconChip>
              {label}
            </dt>
            <dd>
              {days && <Sparkline values={days.map((point) => point[series])} tone={tone} />}
              <NumberFlow value={totals[key]} currency={currency} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Small multiples use the same period as the detailed chart below. */
function Sparkline({ values, tone }: { values: number[]; tone: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  if (!span) return null;
  const y = (v: number) => 30 - ((v - min) / span) * 26;
  const points = values.map((v, i) => (2 + (96 * i) / (values.length - 1)) + ',' + y(v));
  return (
    <svg className="home-spark" viewBox="0 0 102 34" fill="none" aria-hidden
      style={{ color: 'var(--' + tone + ')' }}>
      <polyline points={points.join(' ')} stroke="currentColor" strokeWidth="2.2"
        pathLength={1} strokeDasharray={1} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={98} cy={y(values[values.length - 1])} r={3} fill="currentColor" />
    </svg>
  );
}

function Trend({ data, period }: { data: AnalyticsWindow; period: number }) {
  const delta = data.previous?.extrasChangePct;
  if (!data.transactionCount) {
    return (
      <EmptyState icon={<TrendingUp size={20} />} title="No activity in this period"
        description="Your trend will appear here once you sync a transaction." />
    );
  }
  return (
    <>
      <div className="home-period-total">
        <NumberFlow value={data.totalExtras} currency="EXTRAS" />
        {delta != null && (
          <span>
            <b className={delta < 0 ? 'text-danger' : 'text-success'}>{formatDelta(delta)}</b>
            {' '}vs. prior {period} days
          </span>
        )}
      </div>
      <Suspense fallback={<Skeleton className="flex-1" />}>
        <ExtrasPlot data={data.days} />
      </Suspense>
    </>
  );
}

function RecentActivity({ rows, days, today, loading }: {
  rows: LocalTransaction[];
  days?: AnalyticsDailyPoint[];
  today: string;
  loading: boolean;
}) {
  const recentDays = days?.filter((day) => day.count || day.isDayOff).slice(-4).reverse() ?? [];
  return (
    <section className="card home-recent" aria-labelledby="recent-heading">
      <div className="home-card-head">
        <h2 id="recent-heading">{rows.length ? 'Recent entries' : 'Recent days'}</h2>
        <Link to="/timeline">Timeline <ArrowUpRight size={15} aria-hidden /></Link>
      </div>
      {loading ? (
        <LoadingRows />
      ) : rows.length ? (
        <ul>
          {rows.map((row) => {
            const name = row.customerNameSnapshot || 'Row ' + row.srNumber;
            return (
              <li key={row.id}>
                <Link to={'/ledger?date=' + today + '&row=' + encodeURIComponent(row.id)}>
                  <AvatarChip name={name} />
                  <div>
                    <p className="truncate">{name}</p>
                    <small>{formatTime(row.updatedAt)}</small>
                  </div>
                  <div className="home-recent-amount">
                    <p className="num">{row.inrAmount == null ? '—' : formatMoney(row.inrAmount)}</p>
                    {row.status === 'COMPLETED'
                      ? <small className="text-success">Done</small>
                      : <small className="text-warning">Pending</small>}
                  </div>
                  <ChevronRight size={16} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : recentDays.length ? (
        <ul>
          {recentDays.map((day) => (
            <li key={day.date}>
              <Link to={'/ledger?date=' + day.date}>
                <IconChip size="sm"><CalendarDays size={16} /></IconChip>
                <div>
                  <p>{formatDateMedium(day.date)}</p>
                  <small>{day.isDayOff ? 'Day Off' : day.count + (day.count === 1 ? ' transaction' : ' transactions')}</small>
                </div>
                {!day.isDayOff && <p className="num home-recent-amount">{formatMoney(day.inr)}</p>}
                <ChevronRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<CalendarDays size={20} />} title="No recent activity"
          description="Open a ledger to see your entries here." />
      )}
    </section>
  );
}
