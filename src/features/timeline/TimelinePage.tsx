/**
 * Timeline (09-timeline-search-and-filters.txt).
 *
 * Reverse-chronological ledger days with server-side pagination and the
 * full combinable filter set (date range, customer, completion status,
 * amount range on a selectable field, free text). Every filter is a query
 * parameter on GET /api/timeline and is re-scoped to the session user
 * server-side regardless of what we send (09 s3).
 *
 * Offline (09 s6): falls back to whatever Dexie already has, clearly
 * labelled as a partial local view - never an error.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays, CalendarOff, ChevronRight, CircleAlert, CircleCheck,
  CloudOff, Search, SlidersHorizontal, X,
} from 'lucide-react';
import { computeTotals, localDateKey } from '../../../shared/business-rules';
import type { Customer, ListResponse, TimelineDayItem } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { Button, Card, EmptyState, Input, Label, Select } from '../../components/ui/primitives';
import { LoadingRows } from '../../components/ui/query-states';
import { StatusBadge } from '../../components/ui/shell-primitives';
import { ApiError, apiGet } from '../../lib/api';
import { useSession } from '../../hooks/use-session';
import { formatDateMedium, formatMoney, formatNumber, formatWeekday } from '../../lib/format';
import './timeline.css';

type StatusFilter = 'ANY' | 'COMPLETED' | 'PENDING' | 'INCOMPLETE' | 'READY';
type AmountField = 'inr' | 'usdt' | 'rub' | 'extras';

interface Filters {
  from: string;
  to: string;
  customerId: string;
  status: StatusFilter;
  amountField: AmountField;
  minAmount: string;
  maxAmount: string;
  q: string;
}

const EMPTY_FILTERS: Filters = {
  from: '',
  to: '',
  customerId: '',
  status: 'ANY',
  amountField: 'inr',
  minAmount: '',
  maxAmount: '',
  q: '',
};

const STATUSES: Record<StatusFilter, string> = {
  ANY: 'Any status',
  COMPLETED: 'Completed',
  PENDING: 'Pending',
  READY: 'Ready',
  INCOMPLETE: 'Incomplete',
};

const AMOUNT_FIELDS: Record<AmountField, string> = {
  inr: 'INR', usdt: 'USDT', rub: 'Final RUB', extras: 'Extras',
};

export function TimelinePage() {
  const navigate = useNavigate();
  const { db } = useSession();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [items, setItems] = useState<TimelineDayItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const request = useRef(0);
  const search = useRef<HTMLInputElement>(null);
  const filterToggle = useRef<HTMLButtonElement>(null);

  // Free text debounces itself; structured filters apply on demand.
  useEffect(() => {
    const t = window.setTimeout(
      () => setApplied((prev) => prev.q === filters.q.trim() ? prev : { ...prev, q: filters.q.trim() }),
      320,
    );
    return () => window.clearTimeout(t);
  }, [filters.q]);

  useEffect(() => {
    void apiGet<ListResponse<Customer>>('/api/customers?pageSize=100')
      .then((r) => setCustomers(r.items))
      .catch(() => undefined);
  }, []);

  const queryString = useCallback(
    (targetPage: number) => {
      const qs = new URLSearchParams({ page: String(targetPage), pageSize: '30' });
      if (applied.from) qs.set('from', applied.from);
      if (applied.to) qs.set('to', applied.to);
      if (applied.customerId) qs.set('customerId', applied.customerId);
      if (applied.status !== 'ANY') qs.set('status', applied.status);
      if (applied.minAmount || applied.maxAmount) {
        qs.set('amountField', applied.amountField);
        if (applied.minAmount) qs.set('minAmount', applied.minAmount);
        if (applied.maxAmount) qs.set('maxAmount', applied.maxAmount);
      }
      if (applied.q) qs.set('q', applied.q);
      return qs.toString();
    },
    [applied],
  );

  const load = useCallback(
    async (targetPage: number, replace: boolean) => {
      const current = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const res = await apiGet<ListResponse<TimelineDayItem>>(
          `/api/timeline?${queryString(targetPage)}`,
        );
        if (current !== request.current) return;
        setItems((prev) => (replace ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setPage(res.page);
        setOffline(false);
      } catch (e) {
        if (current !== request.current) return;
        if (e instanceof ApiError && e.isTransient) setOffline(true);
        else setError(e instanceof ApiError ? e.message : 'Could not load the timeline.');
      } finally {
        if (current === request.current) setLoading(false);
      }
    },
    [queryString],
  );

  useEffect(() => {
    const refresh = () => void load(1, true);
    refresh();
    window.addEventListener('online', refresh);
    return () => {
      request.current++;
      window.removeEventListener('online', refresh);
    };
  }, [load]);

  /* Local Dexie fallback so the timeline still shows something offline. */
  const localDays = useLiveQuery(async () => {
    if (!db) return [] as TimelineDayItem[];
    const days = await db.ledgerDays.toArray();
    const out: TimelineDayItem[] = [];
    for (const d of days) {
      const rows = (await db.transactions.where('ledgerDayId').equals(d.id).toArray()).filter(
        (r) => !r.isDeleted,
      );
      out.push({
        date: d.date,
        ledgerDayId: d.id,
        status: d.status,
        transactionCount: rows.length,
        totals: computeTotals(rows),
      });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [db], [] as TimelineDayItem[]);

  const visible = offline ? (localDays ?? []) : items;
  const hasMore = !offline && items.length < total;
  const grouped = useMemo(() => groupByMonth(visible), [visible]);
  const count = offline ? visible.length : total;
  const tags: { text: string; reset: Partial<Filters> }[] = [];
  if (applied.from) tags.push({ text: 'From ' + formatDateMedium(applied.from), reset: { from: '' } });
  if (applied.to) tags.push({ text: 'To ' + formatDateMedium(applied.to), reset: { to: '' } });
  if (applied.customerId) {
    const name = customers.find((c) => c.id === applied.customerId)?.name;
    tags.push({ text: name ?? 'Customer', reset: { customerId: '' } });
  }
  if (applied.status !== 'ANY') tags.push({ text: STATUSES[applied.status], reset: { status: 'ANY' } });
  if (applied.minAmount || applied.maxAmount) {
    const unit = AMOUNT_FIELDS[applied.amountField];
    const min = applied.minAmount && 'Min ' + applied.minAmount;
    const max = applied.maxAmount && 'Max ' + applied.maxAmount;
    tags.push({ text: unit + ' · ' + [min, max].filter(Boolean).join(' – '), reset: { minAmount: '', maxAmount: '' } });
  }

  const clear = () => {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    search.current?.focus();
  };
  const closeFilters = () => {
    setShowFilters(false);
    filterToggle.current?.focus();
  };
  const filtered = tags.length > 0 || Boolean(applied.q);

  return (
    <Page
      title="Timeline"
      subtitle={<span role="status">{loading && !count ? 'Loading history…' :
        formatNumber(count) + (count === 1 ? ' day' : ' days') +
        (offline ? ' on this device' : filtered ? ' matching your search' : ' recorded')}</span>}
      actions={
        <Link to="/ledger" className="btn btn-secondary btn-md">
          <CalendarDays size={16} aria-hidden /> Open today
        </Link>
      }
    >
      <div className="history">
        <div className="history-search">
          <div>
            <Search size={18} aria-hidden />
            <Input
              ref={search}
              value={filters.q}
              maxLength={120}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              placeholder="Find a name or note"
              aria-label="Search the timeline"
            />
            {filters.q && (
              <Button size="icon" variant="ghost" aria-label="Clear search" onClick={() => {
                setFilters({ ...filters, q: '' });
                search.current?.focus();
              }}>
                <X size={16} aria-hidden />
              </Button>
            )}
          </div>
          <Button
            ref={filterToggle}
            aria-expanded={showFilters}
            aria-controls={showFilters ? 'history-filters' : undefined}
            variant={showFilters || tags.length ? 'subtle' : 'secondary'}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={17} aria-hidden />
            Filters{tags.length ? ' (' + tags.length + ')' : ''}
          </Button>
        </div>
        {showFilters && (
          <form
            id="history-filters"
            aria-label="Filter ledger days"
            className="history-form card p-4 sm:p-5 animate-fade-rise"
            onKeyDown={(e) => { if (e.key === 'Escape') closeFilters(); }}
            onSubmit={(e) => {
              e.preventDefault();
              setApplied({ ...filters, q: filters.q.trim() });
              closeFilters();
            }}
          >
            <div className="history-form-grid">
              <div>
                <Label htmlFor="f-from">From</Label>
                <Input id="f-from" type="date" max={filters.to} value={filters.from}
                  onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="f-to">To</Label>
                <Input id="f-to" type="date" min={filters.from} value={filters.to}
                  onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="f-customer">Customer</Label>
                <Select id="f-customer" value={filters.customerId}
                  onChange={(e) => setFilters({ ...filters, customerId: e.target.value })}>
                  <option value="">Any customer</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="f-status">Status</Label>
                <Select id="f-status" value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value as StatusFilter })}>
                  {Object.entries(STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="f-field">Amount field</Label>
                <Select id="f-field" value={filters.amountField}
                  onChange={(e) => setFilters({ ...filters, amountField: e.target.value as AmountField })}>
                  {Object.entries(AMOUNT_FIELDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="f-min">Min amount</Label>
                <Input id="f-min" type="number" step="any" min="0" max={filters.maxAmount}
                  inputMode="decimal" placeholder="0" value={filters.minAmount}
                  onChange={(e) => setFilters({ ...filters, minAmount: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="f-max">Max amount</Label>
                <Input id="f-max" type="number" step="any" min={filters.minAmount || 0}
                  inputMode="decimal" placeholder="Any" value={filters.maxAmount}
                  onChange={(e) => setFilters({ ...filters, maxAmount: e.target.value })} />
              </div>
            </div>
            <footer>
              <Button type="button" variant="ghost" onClick={clear}>Clear all</Button>
              <Button type="submit" variant="primary">Apply filters</Button>
            </footer>
          </form>
        )}
        {tags.length > 0 && (
          <div className="history-tags" role="group" aria-label="Applied filters">
            {tags.map(({ text, reset }) => (
              <button type="button" key={Object.keys(reset)[0]} aria-label={'Remove filter ' + text}
                onClick={() => {
                  setFilters({ ...filters, ...reset });
                  setApplied({ ...applied, ...reset });
                  filterToggle.current?.focus();
                }}>
                <span className="truncate">{text}</span> <X size={13} aria-hidden />
              </button>
            ))}
          </div>
        )}
        {offline && (
          <div className="history-banner" role="status">
            <CloudOff size={18} aria-hidden />
            <p>Full history is unavailable. Showing all days saved on this device without filters.</p>
            <Button size="sm" loading={loading} onClick={() => void load(1, true)}>Retry</Button>
          </div>
        )}
        {error ? (
          <Card>
            <EmptyState
              icon={<CircleAlert size={22} />}
              title="Timeline unavailable"
              description={error}
              action={<Button onClick={() => void load(1, true)}>Retry</Button>}
            />
          </Card>
        ) : loading && visible.length === 0 ? (
          <Card><LoadingRows count={6} /></Card>
        ) : visible.length === 0 ? (
          <Card>
            <EmptyState
              icon={<CalendarDays size={22} />}
              title={offline ? 'No days saved on this device' : filtered ? 'No matching days' : 'No days recorded yet'}
              description={offline ? 'Reconnect to see your full history.' : filtered
                ? 'Try another search or remove a filter.' : 'Days appear here when you record them in the ledger.'}
              action={filtered && !offline ? (
                <Button onClick={clear}>Clear filters</Button>
              ) : (
                <Button variant="primary" onClick={() => navigate('/ledger')}>Open today</Button>
              )}
            />
          </Card>
        ) : (
          <>
            {grouped.map(([month, days]) => (
              <section key={month} aria-label={month}>
                <div className="history-month"><h2>{month}</h2></div>
                <div className="card history-group">
                  <div className="history-row history-head" aria-hidden>
                    <span>Date</span><span>Completion</span>
                    <span>INR</span><span>USDT</span><span>Final RUB</span><span>Extras</span>
                  </div>
                  <ul>
                    {days.map((day) => <li key={day.date}><DayRow item={day} /></li>)}
                  </ul>
                </div>
              </section>
            ))}
            {hasMore && (
              <div className="flex justify-center mt-5">
                <Button loading={loading} onClick={() => void load(page + 1, false)}>
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Page>
  );
}

function DayRow({ item }: { item: TimelineDayItem }) {
  const { date, totals, transactionCount: count } = item;
  const off = item.status === 'DAY_OFF';
  const pct = totals.rowCount ? Math.round(totals.completedCount / totals.rowCount * 100) : 0;
  const today = date === localDateKey();
  const caption = off
    ? count ? count + (count === 1 ? ' preserved row' : ' preserved rows') : 'No trading'
    : count ? formatNumber(count) + (count === 1 ? ' transaction' : ' transactions') : 'No entries';
  return (
    <Link className="history-row history-day" to={'/ledger?date=' + date}>
      <div className="history-date">
        <time className="history-stamp" dateTime={date} aria-current={today ? 'date' : undefined}>
          <b className="num">{Number(date.slice(-2))}</b>
          {formatWeekday(date)}
        </time>
        <div>
          <p>{today ? 'Today' : formatDateMedium(date)}</p>
          <small>{caption}</small>
        </div>
      </div>
      {off ? (
        <div className="history-status">
          <StatusBadge tone="warning" icon={<CalendarOff size={13} aria-hidden />}>Day Off</StatusBadge>
        </div>
      ) : count > 0 && (
        <>
          <div className="history-status">
            {totals.completedCount === count ? (
              <StatusBadge tone="success" icon={<CircleCheck size={13} aria-hidden />}>Done</StatusBadge>
            ) : (
              <>
                <span className="history-meter" aria-hidden><span style={{ width: pct + '%' }} /></span>
                <span className="num">{pct}%<span className="sr-only"> complete</span></span>
              </>
            )}
          </div>
          <dl>
            <div className="history-amount"><dt>INR</dt><dd className="num">{formatMoney(totals.totalInr)}</dd></div>
            <div className="history-amount"><dt>USDT</dt><dd className="num">{formatMoney(totals.totalUsdt, 'USDT')}</dd></div>
            <div className="history-amount"><dt>Final RUB</dt><dd className="num">{formatMoney(totals.totalRub, 'RUB')}</dd></div>
            <div className="history-amount"><dt>Extras</dt><dd className="num">{formatMoney(totals.totalExtras, 'EXTRAS')}</dd></div>
          </dl>
        </>
      )}
      <ChevronRight size={17} aria-hidden />
    </Link>
  );
}

function groupByMonth(items: TimelineDayItem[]): Array<[string, TimelineDayItem[]]> {
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const map = new Map<string, TimelineDayItem[]>();
  for (const item of items) {
    const [y, m] = item.date.split('-');
    const key = `${MONTHS[Number(m) - 1]} ${y}`;
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  }
  return [...map.entries()];
}
