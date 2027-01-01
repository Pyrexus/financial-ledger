/** Daily figures come from the API. Each chart includes a table of its exact values. */
import { useId, useState, useSyncExternalStore, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsDailyPoint } from '../../../shared/types';
import { NumberFlow } from '../../components/ui/NumberFlow';
import { Card, SectionTitle } from '../../components/ui/primitives';
import { formatDateMedium, formatDateShort, formatMoney, formatNumber, parseDateKey } from '../../lib/format';

import './analytics.css';

type DailyPoint = AnalyticsDailyPoint & { rolling?: number };
const SERIES = {
  count: { name: 'Transactions', color: 'var(--chart-1)', format: (v: number) => formatNumber(v) },
  rolling: { name: '7-day average', color: 'var(--chart-2)', format: (v: number) => formatNumber(v, 1) },
  extras: { name: 'Extras', color: 'var(--chart-1)', format: (v: number) => formatMoney(v, 'EXTRAS') },
  inr: { name: 'INR', color: 'var(--chart-1)', format: (v: number) => formatMoney(v, 'INR') },
  usdt: { name: 'USDT', color: 'var(--chart-2)', format: (v: number) => formatMoney(v, 'USDT') },
  rub: { name: 'RUB', color: 'var(--chart-3)', format: (v: number) => formatMoney(v, 'RUB') },
};
type SeriesKey = keyof typeof SERIES;

function useChartMotion() {
  const [motion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)'));
  const reduced = useSyncExternalStore(
    (update) => {
      motion.addEventListener('change', update);
      return () => motion.removeEventListener('change', update);
    },
    () => motion.matches,
  );
  return { isAnimationActive: !reduced, animationDuration: 560, animationEasing: 'ease-out' as const };
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ dataKey: SeriesKey; value: number; payload: DailyPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  return (
    <div className="glass analytics-tooltip">
      <p>{formatDateMedium(day.date)}{day.isDayOff && ' · Day off'}</p>
      {payload.map(({ dataKey, value }) => (
        <div key={dataKey}>
          <span><i style={{ background: SERIES[dataKey].color }} />{SERIES[dataKey].name}</span>
          <span className="num">{SERIES[dataKey].format(value)}</span>
        </div>
      ))}
    </div>
  );
}

interface PlotProps {
  title: string;
  data: DailyPoint[];
  series: SeriesKey[];
  children: ReactElement;
}

function DailyChart({
  className,
  title,
  subtitle,
  data,
  series,
  legend,
  children,
}: PlotProps & {
  className: string;
  subtitle: string;
  legend?: ReactNode;
}) {
  return (
    <Card className={`analytics-chart ${className}`}>
      <div className="analytics-heading">
        <SectionTitle title={title} subtitle={subtitle} />
        {legend}
      </div>
      <ChartPlot title={title} data={data} series={series}>{children}</ChartPlot>
    </Card>
  );
}

function ChartPlot({ title, data, series, children }: PlotProps) {
  return (
    <>
      <div
        className="analytics-plot"
        onPointerDown={(event) => {
          // Focus initializes the keyboard cursor. Do it before the tap picks a date.
          if (event.pointerType === 'touch') {
            event.currentTarget.querySelector<SVGSVGElement>('.recharts-surface')?.focus({ preventScroll: true });
          }
        }}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {children}
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {series.map((key) => <th key={key} scope="col">{SERIES[key].name}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((day) => (
              <tr key={day.date}>
                <th scope="row">{formatDateMedium(day.date)}{day.isDayOff && ' · Day off'}</th>
                {series.map((key) => <td key={key}>{SERIES[key].format(day[key] ?? 0)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
const axis = {
  tick: { fontSize: 11.5, fill: 'var(--text-3)' },
  tickLine: false,
  axisLine: false,
  tickMargin: 9,
};
const dates = {
  ...axis,
  dataKey: 'date',
  tickFormatter: formatDateShort,
  interval: 'preserveStartEnd' as const,
  minTickGap: 12,
};
const grid = { vertical: false, stroke: 'var(--chart-grid)', strokeDasharray: '3 4' };
const activeDot = { r: 4.5, strokeWidth: 2, stroke: 'var(--card-bg)' };
const plot = { accessibilityLayer: true, margin: { top: 10, right: 8, bottom: 0, left: 0 } };
const tooltip = {
  content: <ChartTooltip />,
  cursor: { stroke: 'var(--border-strong)', strokeDasharray: '4 3' },
  isAnimationActive: false,
};

/** Keep the average to one decimal. Days off never enter the divisor. */
export function VolumeChart({ data }: { data: AnalyticsDailyPoint[] }) {
  const motion = useChartMotion();
  const fillId = useId();
  const withAvg = data.map((d, i) => {
    const window = data.slice(Math.max(0, i - 6), i + 1).filter((x) => !x.isDayOff);
    const avg = window.length ? window.reduce((s, x) => s + x.count, 0) / window.length : 0;
    return { ...d, rolling: Math.round(avg * 10) / 10 };
  });
  const short = data.length <= 7;
  const radius = short ? 7 : 3;

  return (
    <DailyChart
      className="analytics-volume"
      title="Daily Volume"
      subtitle={data.length ? `${formatDateMedium(data[0].date)} – ${formatDateMedium(data[data.length - 1].date)}` : ''}
      data={withAvg}
      series={['count', 'rolling']}
      legend={
        <div className="analytics-legend">
          <span><i className="analytics-key-bar" />Transactions</span>
          <span title="7-day rolling average, excluding days off">
            <i className="analytics-key-line" />7-day average
          </span>
        </div>
      }
    >
      <ComposedChart {...plot} data={withAvg} title="Daily transactions and 7-day rolling average">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES.count.color} />
            <stop offset="100%" stopColor={SERIES.count.color} stopOpacity={0.62} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} />
        <XAxis {...dates} />
        <YAxis {...axis} allowDecimals={false} tickFormatter={compact.format} width={36} />
        <Tooltip {...tooltip} />
        <Bar
          {...motion}
          dataKey="count"
          name={SERIES.count.name}
          fill={`url(#${fillId})`}
          radius={[radius, radius, 0, 0]}
          maxBarSize={short ? 56 : 25}
        />
        <Line
          {...motion}
          type="monotone"
          dataKey="rolling"
          name={SERIES.rolling.name}
          stroke={SERIES.rolling.color}
          strokeWidth={2.5}
          dot={short && { r: 3.5, fill: 'var(--card-bg)', strokeWidth: 2 }}
          activeDot={activeDot}
        />
      </ComposedChart>
    </DailyChart>
  );
}

export function ExtrasTrend({ data }: { data: AnalyticsDailyPoint[] }) {
  return (
    <Card className="analytics-chart analytics-extras">
      <div className="analytics-heading">
        <SectionTitle title="Extras Trend" subtitle="Daily extras earned" />
      </div>
      <ExtrasPlot data={data} />
    </Card>
  );
}

export function ExtrasPlot({ data }: { data: AnalyticsDailyPoint[] }) {
  const motion = useChartMotion();
  const fillId = useId();
  return (
    <ChartPlot title="Daily extras" data={data} series={['extras']}>
      <AreaChart {...plot} data={data} title="Daily extras earned">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES.extras.color} stopOpacity={0.24} />
            <stop offset="100%" stopColor={SERIES.extras.color} stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} />
        <XAxis {...dates} padding={{ left: 6, right: 8 }} />
        <YAxis {...axis} tickFormatter={compact.format} width={46} />
        <Tooltip {...tooltip} />
        <Area
          {...motion}
          type="monotone"
          dataKey="extras"
          name={SERIES.extras.name}
          stroke={SERIES.extras.color}
          strokeWidth={2.5}
          fill={`url(#${fillId})`}
          dot={data.length <= 7 && { r: 3.5, fill: 'var(--surface-1)', strokeWidth: 2 }}
          activeDot={activeDot}
        />
      </AreaChart>
    </ChartPlot>
  );
}

const CURRENCIES = ['inr', 'usdt', 'rub'] as const;
type Currency = typeof CURRENCIES[number];

/** Let smaller series be inspected on their own. The shared axis has no currency symbol. */
export function CurrencyChart({ data }: { data: AnalyticsDailyPoint[] }) {
  const motion = useChartMotion();
  const [hidden, setHidden] = useState<Currency[]>([]);
  const visible = CURRENCIES.filter((key) => !hidden.includes(key));
  return (
    <DailyChart
      className="analytics-currencies"
      title="Currency Movement"
      subtitle="No currency conversion"
      data={data}
      series={visible}
      legend={
        <div className="analytics-legend analytics-filters" role="group" aria-label="Visible currencies">
          {CURRENCIES.map((key) => {
            const shown = visible.includes(key);
            const last = shown && visible.length === 1;
            const { name, color } = SERIES[key];
            return (
              <button
                key={key}
                type="button"
                title={last ? 'Show all currencies' : `${shown ? 'Hide' : 'Show'} ${name}`}
                aria-pressed={shown}
                onClick={() => setHidden(last ? [] : shown ? [...hidden, key] : hidden.filter((k) => k !== key))}
              >
                <i style={{ background: color }} />{name}
              </button>
            );
          })}
        </div>
      }
    >
      <LineChart {...plot} data={data} title="Daily currency totals without conversion">
        <CartesianGrid {...grid} />
        <XAxis {...dates} />
        <YAxis {...axis} tickFormatter={compact.format} width={46} />
        <Tooltip {...tooltip} />
        {visible.map((key) => (
          <Line
            {...motion}
            key={key}
            type="monotone"
            dataKey={key}
            name={SERIES[key].name}
            stroke={SERIES[key].color}
            strokeWidth={2.25}
            dot={false}
            activeDot={activeDot}
          />
        ))}
      </LineChart>
    </DailyChart>
  );
}

/** Arrow keys move by a day or week. Keep just the selected day in the tab order. */
export function ActivityCalendar({ data }: { data: AnalyticsDailyPoint[] }) {
  const [selected, setSelected] = useState<number>();
  if (!data.length) return null;
  const max = Math.max(1, ...data.map((day) => day.count));
  const active = data[selected ?? data.findIndex((day) => day.count === max)] ?? data[0];
  const firstColumn = parseDateKey(data[0].date).getDay() + 1;
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next: Record<string, number> = {
      ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 7, ArrowDown: index + 7,
      Home: 0, End: data.length - 1,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    const target = next[event.key];
    if (!data[target]) return;
    setSelected(target);
    event.currentTarget.parentElement?.querySelectorAll('button')[target]?.focus();
  };
  const caption = (day: AnalyticsDailyPoint) =>
    day.isDayOff ? 'Day off' : `${formatNumber(day.count)} transaction${day.count === 1 ? '' : 's'}`;

  return (
    <Card className="analytics-calendar">
      <SectionTitle title="Activity Calendar" />
      <div className="analytics-week" role="group" aria-label="Daily volume. Use arrow keys to change dates.">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => (
          <span key={name} aria-hidden>{name}</span>
        ))}
        {data.map((day, index) => {
          const label = `${formatDateMedium(day.date)} · ${caption(day)}`;
          const volume = day.count === max ? 4 : Math.ceil((day.count / max) * 3);
          return (
            <button
              key={day.date}
              type="button"
              data-activity={day.isDayOff ? 'off' : volume}
              aria-label={label}
              title={label}
              aria-pressed={day === active}
              tabIndex={day === active ? 0 : -1}
              style={{ gridColumn: index === 0 ? firstColumn : undefined }}
              onClick={() => setSelected(index)}
              onKeyDown={(event) => move(event, index)}
            >
              {Number(day.date.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="analytics-scale">
        <span>None</span>
        {[0, 1, 2, 3, 4].map((level) => <i key={level} data-activity={level} />)}
        <span>Busiest</span>
        <i data-activity="off" />
        <span>Day off</span>
      </div>
      <div className="analytics-selected-day">
        <time dateTime={active.date}>{formatDateMedium(active.date)}</time>
        <span className="num">{caption(active)}</span>
      </div>
    </Card>
  );
}

export function CompletionBar({
  completed,
  pending,
  average,
}: {
  completed: number;
  pending: number;
  average?: number;
}) {
  const total = completed + pending;
  const pct = total > 0 ? (completed / total) * 100 : 0;
  const description = `${formatNumber(completed)} of ${formatNumber(total)} completed`;
  return (
    <Card className="analytics-completion">
      <SectionTitle title="Completion Rate" />
      <div className="analytics-rate">
        <span className="num"><NumberFlow value={Math.round(pct)} />%</span>
        <span>{description}</span>
      </div>
      <div
        className="analytics-meter"
        role="meter"
        aria-label="Completion rate"
        aria-valuenow={Math.round(pct)}
        aria-valuetext={description}
        aria-valuemax={100}
        aria-valuemin={0}
      >
        <span style={{ width: `${pct}%` }} />
        {pending > 0 && <i />}
      </div>
      <dl>
        <div><dt><i />Completed</dt><dd><NumberFlow value={completed} /></dd></div>
        <div><dt><i />Pending</dt><dd><NumberFlow value={pending} /></dd></div>
        {average !== undefined && (
          <div><dt>Average transaction value</dt><dd><NumberFlow value={average} currency="INR" /></dd></div>
        )}
      </dl>
    </Card>
  );
}

export function RankedBars({
  items,
  valueFormat,
  onSelect,
  emptyLabel = 'No data yet',
}: {
  items: Array<{ id?: string; label: string; value: number; sub?: string }>;
  valueFormat: (v: number) => string;
  onSelect?: (id: string) => void;
  emptyLabel?: string;
}) {
  if (!items.length) return <p className="analytics-no-ranks">{emptyLabel}</p>;
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <ol className="analytics-ranks">
      {items.map(({ id, label, sub, value }) => {
        const content = (
          <>
            <span className="analytics-rank-label">
              <span>{label}{sub && <small className="num">{sub}</small>}</span>
              <span className="num">{valueFormat(value)}{id && onSelect && <ChevronRight size={16} aria-hidden />}</span>
            </span>
            <span className="analytics-rank-bar" aria-hidden>
              <i style={{ width: `${(value / max) * 100}%` }} />
            </span>
          </>
        );
        return (
          <li key={id ?? label}>
            {id && onSelect ? (
              <button type="button" onClick={() => onSelect(id)}>{content}</button>
            ) : <div>{content}</div>}
          </li>
        );
      })}
    </ol>
  );
}
