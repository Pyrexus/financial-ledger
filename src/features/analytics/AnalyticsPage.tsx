/** Aggregates are returned by the Worker and cached per reporting period. */
import { useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import {
  CalendarDays,
  ChartNoAxesCombined,
  Clock,
  CloudOff,
  Coins,
  IndianRupee,
  Receipt,
  RussianRuble,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { localDateKey } from '../../../shared/business-rules';
import type { AnalyticsAllTime, AnalyticsMonthly } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { NumberFlow } from '../../components/ui/NumberFlow';
import { Badge, Button, Card, EmptyState, SectionTitle, Skeleton } from '../../components/ui/primitives';
import { StatCard } from '../../components/ui/shell-primitives';
import { ApiError, apiGet } from '../../lib/api';
import { formatDateMedium, formatMoney, formatNumber, parseDateKey, type CurrencyKey } from '../../lib/format';
import {
  ActivityCalendar,
  CompletionBar,
  CurrencyChart,
  ExtrasTrend,
  RankedBars,
  VolumeChart,
} from './charts';
import { useTodayReport, useWindowReport } from './useReports';

type Range = 'today' | '7d' | '30d' | 'monthly' | 'all-time';

const RANGES: Array<{ id: Range; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'all-time', label: 'All time' },
];

const STALE = 60_000;
const currentMonth = () => localDateKey().slice(0, 7);
const tradingDays = (n: number) => `${formatNumber(n)} trading day${n === 1 ? '' : 's'}`;
const daysOff = (n: number) => `${formatNumber(n)} day${n === 1 ? '' : 's'} off`;
const transactionCount = (n: number) => `${formatNumber(n)} transaction${n === 1 ? '' : 's'}`;
const monthLabel = (key: string) =>
  parseDateKey(key).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

export function AnalyticsPage() {
  const [range, setRange] = useState<Range>('7d');
  const [month, setMonth] = useState(currentMonth);

  return (
    <Page
      title="Analytics"
      actions={
        <div className="analytics-tools">
          <div className="segment analytics-period" role="group" aria-label="Analytics period">
            {RANGES.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)}>
                {label}
              </button>
            ))}
          </div>
          {range === 'monthly' && (
            <input
              type="month"
              aria-label="Select month"
              value={month}
              max={currentMonth()}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) setMonth(e.target.value);
              }}
            />
          )}
        </div>
      }
    >
      <div className="analytics">
        {range === 'today' && <TodayView />}
        {range === '7d' && <WindowView key="7d" period={7} />}
        {range === '30d' && <WindowView key="30d" period={30} />}
        {range === 'monthly' && <MonthlyView month={month} />}
        {range === 'all-time' && <AllTimeView />}
      </div>
    </Page>
  );
}

type MetricProps = Omit<ComponentProps<typeof StatCard>, 'value' | 'icon'> & {
  value: number;
  currency?: CurrencyKey;
  decimals?: number;
  icon: LucideIcon;
};

function Metric({ value, currency, decimals, icon: Icon, ...card }: MetricProps) {
  return (
    <StatCard
      {...card}
      icon={<Icon size={18} />}
      value={<NumberFlow value={value} currency={currency} decimals={decimals} />}
    />
  );
}

function LoadingGrid() {
  return (
    <div className="analytics-report" role="status">
      <span className="sr-only">Loading analytics</span>
      <div className="analytics-metrics">
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i}>
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-7 w-3/4 mt-4" />
            <Skeleton className="h-3 w-1/2 mt-3" />
          </Card>
        ))}
      </div>
      <Card>
        <Skeleton className="h-4 w-32 mb-5" />
        <Skeleton className="h-[220px]" />
      </Card>
    </div>
  );
}

function listenForNetworkChange(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

/** A paused request may already have a usable result from this session. */
function Report<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  const online = useSyncExternalStore(listenForNetworkChange, () => navigator.onLine);
  const offline = !online || query.isPaused;
  const { data, error, isLoading, isFetching } = query;

  if (isLoading && !offline) return <LoadingGrid />;
  const retry = (
    <Button size="sm" loading={isFetching} disabled={isFetching} onClick={() => void query.refetch()}>
      Try again
    </Button>
  );
  if (data == null || (error instanceof ApiError && [401, 403].includes(error.status))) {
    return (
      <Card>
        <EmptyState
          icon={offline ? <CloudOff size={20} /> : <ChartNoAxesCombined size={20} />}
          title={offline ? 'You’re Offline' : 'Analytics Unavailable'}
          description={offline ? 'Reconnect to load this period.' : 'Couldn’t load figures for this period.'}
          action={!offline && retry}
        />
      </Card>
    );
  }

  return (
    <div className="analytics-report">
      {(offline || error) && (
        <div className="analytics-notice" role="status">
          {offline && <CloudOff size={18} aria-hidden />}
          <span>{offline ? 'You’re offline.' : 'Refresh failed.'} Showing the last available figures.</span>
          {!offline && retry}
        </div>
      )}
      {children(data)}
    </div>
  );
}

function NoActivity({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <EmptyState icon={<ChartNoAxesCombined size={20} />} title={title} description={description} />
    </Card>
  );
}

function TodayView() {
  const query = useTodayReport();

  return (
    <Report query={query}>
      {(data) => (
        <>
          <div className="analytics-metrics">
            <Metric label="INR" value={data.totalInr} currency="INR" icon={IndianRupee} />
            <Metric label="USDT" value={data.totalUsdt} currency="USDT" icon={Wallet} />
            <Metric label="Final RUB" value={data.totalRub} currency="RUB" icon={RussianRuble} tone="info" />
            <Metric label="Extras" value={data.totalExtras} currency="EXTRAS" icon={TrendingUp} tone="success" />
          </div>
          <div className="analytics-pair analytics-today">
            <Card className="analytics-activity">
              <SectionTitle
                title="Activity"
                subtitle={formatDateMedium(data.date)}
                action={data.dayStatus === 'DAY_OFF' && <Badge tone="warning">Day Off</Badge>}
              />
              <p><NumberFlow value={data.transactionCount} /> transaction{data.transactionCount === 1 ? '' : 's'}</p>
            </Card>
            <CompletionBar completed={data.completedCount} pending={data.pendingCount} />
          </div>
        </>
      )}
    </Report>
  );
}

function WindowView({ period }: { period: 7 | 30 }) {
  const query = useWindowReport(period);
  const comparison = (delta?: number | null) =>
    Number.isFinite(delta) ? `vs. prior ${period} days` : 'No prior comparison';

  return (
    <Report query={query}>
      {(data) => (
        <>
          <div className="analytics-metrics">
            <Metric
              label="Transactions"
              value={data.transactionCount}
              icon={Receipt}
              delta={data.previous?.countChangePct}
              caption={comparison(data.previous?.countChangePct)}
            />
            <Metric
              label="Extras"
              value={data.totalExtras} currency="EXTRAS"
              icon={TrendingUp}
              tone="success"
              delta={data.previous?.extrasChangePct}
              caption={comparison(data.previous?.extrasChangePct)}
            />
            <Metric
              label="INR Volume"
              value={data.totalInr} currency="INR"
              icon={IndianRupee}
              tone="info"
              caption={data.dayOffCount
                ? `${tradingDays(data.tradingDayCount)} · ${data.dayOffCount} off`
                : tradingDays(data.tradingDayCount)}
            />
            <Metric
              label="Avg. Transactions"
              value={Number(data.avgTransactionsPerTradingDay.toFixed(1))}
              decimals={1}
              icon={Clock}
              tone="neutral"
              caption="Per trading day"
            />
          </div>

          {data.transactionCount === 0 ? (
            <NoActivity
              title="No Activity in This Period"
              description="Charts will appear when you record transactions in this period."
            />
          ) : (
            <div className="analytics-charts">
              <VolumeChart data={data.days} />
              <CompletionBar completed={data.completedCount} pending={data.pendingCount} />
              <ExtrasTrend data={data.days} />
              <CurrencyChart data={data.days} />
              <ActivityCalendar data={data.days} />
            </div>
          )}
        </>
      )}
    </Report>
  );
}

function MonthlyView({ month }: { month: string }) {
  const [metric, setMetric] = useState<'extras' | 'volume'>('extras');
  const query = useQuery({
    queryKey: ['analytics', 'monthly', month],
    queryFn: () => apiGet<AnalyticsMonthly>(`/api/analytics/monthly?month=${month}`),
    staleTime: STALE,
  });

  return (
    <Report query={query}>
      {(data) => data.transactionCount === 0 ? (
        <NoActivity title="No Activity This Month" description="Choose another month or start recording transactions." />
      ) : (
        <>
          <div className="analytics-metrics">
            <Metric label="Transactions" value={data.transactionCount} icon={Receipt} />
            <Metric label="Extras" value={data.totalExtras} currency="EXTRAS" icon={TrendingUp} tone="success" />
            <Metric label="INR Volume" value={data.totalInr} currency="INR" icon={IndianRupee} tone="info" />
            <Metric
              label="Average Value"
              value={data.avgTransactionValueInr}
              currency="INR"
              icon={Coins}
              tone="neutral"
              caption="Per transaction"
            />
          </div>

          <VolumeChart data={data.days} />
          <div className="analytics-pair analytics-month">
            <Card>
              <div className="analytics-heading">
                <SectionTitle title="Best Performing Days" />
                <div className="segment analytics-metric-switch" role="group" aria-label="Rank days by">
                  {(['extras', 'volume'] as const).map((key) => (
                    <button key={key} type="button" onClick={() => setMetric(key)} aria-pressed={metric === key}>
                      {key === 'extras' ? 'Extras' : 'Volume'}
                    </button>
                  ))}
                </div>
              </div>
              <RankedBars
                items={(metric === 'extras' ? data.bestDaysByExtras : data.bestDaysByVolume)
                  .map((d) => ({ label: formatDateMedium(d.date), value: d.value }))}
                valueFormat={metric === 'extras' ? (v) => formatMoney(v, 'EXTRAS') : transactionCount}
                emptyLabel={metric === 'extras' ? 'No positive extras this month' : 'No transactions this month'}
              />
            </Card>
            <ActivityCalendar key={month} data={data.days} />
          </div>
        </>
      )}
    </Report>
  );
}

function AllTimeView() {
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['analytics', 'all-time'],
    queryFn: () => apiGet<AnalyticsAllTime>('/api/analytics/all-time'),
    staleTime: STALE * 5,
  });

  return (
    <Report query={query}>
      {(data) => data.transactionCount === 0 ? (
        <NoActivity title="No History Yet" description="Your all-time figures will appear after your first transaction." />
      ) : (
        <>
          <div className="analytics-context">
            {data.firstDate && (
              <span>
                <CalendarDays size={18} aria-hidden />
                {formatDateMedium(data.firstDate)} – {formatDateMedium(data.lastDate ?? data.firstDate)}
              </span>
            )}
            <span>{tradingDays(data.tradingDayCount)} · {daysOff(data.dayOffCount)}</span>
          </div>
          <div className="analytics-metrics">
            <Metric label="Transactions" value={data.transactionCount} icon={Receipt} />
            <Metric label="Total INR" value={data.totalInr} currency="INR" icon={IndianRupee} />
            <Metric label="Total USDT" value={data.totalUsdt} currency="USDT" icon={Wallet} tone="info" />
            <Metric label="Total Extras" value={data.totalExtras} currency="EXTRAS" icon={TrendingUp} tone="success" />
          </div>

          <div className="analytics-pair">
            <CompletionBar
              completed={data.completedCount}
              pending={data.pendingCount}
              average={data.avgTransactionValueInr}
            />
            <Card>
              <SectionTitle title="Most Active Days" subtitle="By transaction count" />
              <RankedBars
                items={data.mostActiveDays.map((d) => ({ label: formatDateMedium(d.date), value: d.value }))}
                valueFormat={transactionCount}
              />
            </Card>
          </div>
          <div className="analytics-pair analytics-history">
            <Card>
              <SectionTitle title="Top Customers" subtitle="By transaction count" />
              <RankedBars
                items={data.topCustomers.map((c) => ({
                  id: c.customerId ?? undefined,
                  label: c.name,
                  value: c.count,
                  sub: `${formatMoney(c.extras, 'EXTRAS')} extras`,
                }))}
                valueFormat={transactionCount}
                onSelect={(id) => navigate(`/customers/${id}`)}
                emptyLabel="No linked customers yet"
              />
            </Card>
            <Card>
              <SectionTitle title="Monthly Trend" subtitle="Transactions and extras per month" />
              <RankedBars
                items={data.monthly.slice(-8).reverse().map((m) => ({
                  label: monthLabel(m.month),
                  value: m.count,
                  sub: `${formatMoney(m.extras, 'EXTRAS')} extras`,
                }))}
                valueFormat={transactionCount}
              />
            </Card>
          </div>
        </>
      )}
    </Report>
  );
}
