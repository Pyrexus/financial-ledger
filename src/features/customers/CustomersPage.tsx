/** Reuse the same customer record for the desktop split view and phone detail route. */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, ChevronRight, CircleCheck, Pencil, Phone, Receipt,
  Search, Trash2, UserRoundPlus, UsersRound, X,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { customerCreateSchema, type CustomerCreateInput } from '../../../shared/validation';
import type { Customer, CustomerSummary, ListResponse, Transaction } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import {
  Badge, Button, Card, EmptyState, FieldError, Hint, Input, Label, Skeleton, Textarea,
} from '../../components/ui/primitives';
import { ConfirmDialog, Modal, useToast } from '../../components/ui/overlays';
import { AvatarChip } from '../../components/ui/shell-primitives';
import { LoadingRows, QueryNotice } from '../../components/ui/query-states';
import { NumberFlow } from '../../components/ui/NumberFlow';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api';
import { formatDateMedium, formatMoney, formatNumber, type CurrencyKey } from '../../lib/format';
import './customers.css';

const desktop = '(min-width: 840px)';

export function CustomersPage() {
  const { id } = useParams();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [split, setSplit] = useState(() => window.matchMedia(desktop).matches);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const links = useRef<HTMLUListElement>(null);
  const detail = useRef<HTMLElement>(null);
  const detailOnly = !split && Boolean(id);

  useEffect(() => {
    const media = window.matchMedia(desktop);
    const resize = () => setSplit(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const customers = useQuery({
    queryKey: ['customers', debounced],
    queryFn: () => apiGet<ListResponse<Customer>>(
      '/api/customers?pageSize=100' + (debounced ? '&search=' + encodeURIComponent(debounced) : ''),
    ),
    enabled: !detailOnly,
  });

  const create = useMutation({
    mutationFn: (input: CustomerCreateInput) => apiPost<{ customer: Customer }>('/api/customers', input),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      setCreateOpen(false);
      toast({ title: 'Customer added', description: res.customer.name, tone: 'success' });
    },
  });

  const { data, isLoading } = customers;
  const selected = id ?? (split ? data?.items[0]?.id : undefined);
  const showDetail = Boolean(selected) || (split && isLoading);

  useEffect(() => {
    if (!split) return;
    links.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, split, data]);

  function moveFocus(e: KeyboardEvent<HTMLUListElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const items = Array.from(e.currentTarget.querySelectorAll('a'));
    const i = items.indexOf(e.target as HTMLAnchorElement);
    if (i === -1) return;
    switch (e.key) {
      case 'ArrowUp': items[Math.max(0, i - 1)].focus(); break;
      case 'ArrowDown': items[Math.min(items.length - 1, i + 1)].focus(); break;
      case 'Home': items[0].focus(); break;
      case 'End': items[items.length - 1].focus(); break;
      default: return;
    }
    e.preventDefault();
  }

  function clearSearch() {
    setSearch('');
    setDebounced('');
    searchField.current?.focus();
  }

  const add = (
    <Button
      className="customer-add" variant="primary"
      onClick={() => { create.reset(); setCreateOpen(true); }}
    >
      <UserRoundPlus size={17} aria-hidden />
      Add customer
    </Button>
  );

  return (
    <Page
      title={detailOnly ? undefined : 'Customers'}
      actions={detailOnly ? undefined : add}
    >
      {detailOnly && (
        <Link to="/customers" className="btn btn-ghost btn-sm mb-3 -ml-2">
          <ArrowLeft size={16} aria-hidden /> Customers
        </Link>
      )}
      <div className="customer-browser" data-split={split && showDetail}>
        {!detailOnly && (
          <Card padded={false} className="customer-directory">
            <div className="customer-search">
              <Search aria-hidden size={17} />
              <Input
                ref={searchField}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && search) clearSearch();
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    links.current?.querySelector('a')?.focus();
                  }
                }}
                maxLength={120}
                placeholder="Search by name or phone"
                aria-label="Search customers"
                className={search ? 'pl-10 pr-10' : 'pl-10'}
              />
              {search && (
                <button
                  type="button" className="btn btn-icon btn-ghost"
                  onClick={clearSearch} aria-label="Clear search"
                >
                  <X aria-hidden size={16} />
                </button>
              )}
            </div>
            <div role="status" className="customer-result-count">
              {data && (
                <>
                  {data.items.length < data.total && formatNumber(data.items.length) + ' of '}
                  {formatNumber(data.total)} {debounced ? 'match' : 'customer'}{data.total !== 1 && (debounced ? 'es' : 's')}
                </>
              )}
            </div>
            {customers.isPaused || customers.isError ? (
              <div className="px-4">
                <QueryNotice query={customers} resource="customers" />
                {!data && (
                  <p className="mb-4 text-[13px] text-content-2">Recent customers remain available in the ledger.</p>
                )}
              </div>
            ) : null}
            {isLoading && <div className="p-4"><LoadingRows count={6} /></div>}
            {data && (data.items.length === 0 ? (
              <EmptyState
                icon={<UsersRound size={22} />}
                title={debounced ? 'No matching customers' : 'No customers yet'}
                description={debounced
                  ? 'Try another name or phone number.'
                  : 'Add a customer here or type a name in the daily ledger.'}
                action={debounced ? <Button onClick={clearSearch}>View all customers</Button> : add}
              />
            ) : (
              <>
                {split && <a className="sr-only focus:not-sr-only" href="#customer-detail">Skip to customer details</a>}
                <ul className="customer-results" aria-label="Customer directory" onKeyDown={moveFocus} ref={links}>
                  {data.items.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={'/customers/' + c.id}
                        aria-current={c.id === selected ? 'page' : undefined}
                        onClick={(e) => {
                          if (split && e.detail === 0) requestAnimationFrame(() => detail.current?.focus());
                        }}
                      >
                        <AvatarChip name={c.name} size={38} />
                        <span className="flex-1 min-w-0">
                          <span className="font-semibold block">{c.name}</span>
                          {c.phone && <span className="text-xs text-content-3 tabular-nums">{c.phone}</span>}
                        </span>
                        {!c.isActive && <Badge>Inactive</Badge>}
                        <ChevronRight aria-hidden size={16} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ))}
          </Card>
        )}
        {showDetail && (
          <section
            id="customer-detail" ref={detail} tabIndex={-1}
            aria-label="Customer details" className="customer-detail"
          >
            {selected
              ? <CustomerDetail id={selected} key={selected} mobile={detailOnly} />
              : <DetailLoading />}
          </section>
        )}
      </div>
      <CustomerFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={(v) => create.mutate(v)}
        submitting={create.isPending}
        paused={create.isPaused}
        error={create.error instanceof ApiError ? create.error.message : null}
      />
    </Page>
  );
}

function DetailLoading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading customer details</span>
      <Card className="space-y-4">
        <Skeleton className="h-12 w-1/2" />
        <Skeleton className="h-16" />
      </Card>
      <Card><LoadingRows count={5} /></Card>
    </div>
  );
}

function CustomerDetail({ id, mobile }: { id: string; mobile: boolean }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const customer = useQuery({
    queryKey: ['customer', id],
    queryFn: () => apiGet<{ customer: Customer }>(`/api/customers/${id}`),
  });

  const summary = useQuery({
    queryKey: ['customer', id, 'summary'],
    queryFn: () => apiGet<{ summary: CustomerSummary }>(`/api/customers/${id}/summary`),
  });

  const transactions = useQuery({
    queryKey: ['customer', id, 'transactions'],
    queryFn: () => apiGet<ListResponse<Transaction>>(`/api/customers/${id}/transactions?pageSize=50`),
  });

  const update = useMutation({
    mutationFn: (input: CustomerCreateInput) => apiPatch(`/api/customers/${id}`, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customer', id] });
      void qc.invalidateQueries({ queryKey: ['customers'] });
      setEditOpen(false);
      toast({
        title: 'Customer updated',
        description: 'Past transactions keep the name recorded at the time.',
        tone: 'success',
      });
    },
  });

  const remove = useMutation({
    mutationFn: () => apiDelete(`/api/customers/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      toast({ title: 'Customer removed', tone: 'neutral' });
      setConfirmDelete(false);
      navigate('/customers');
    },
    onError: (e) => toast({
      title: 'Could not remove customer',
      description: e instanceof ApiError ? e.message : 'Try again in a moment.',
      tone: 'danger',
    }),
  });

  if (customer.isLoading) return <DetailLoading />;
  if (!customer.data || (customer.error instanceof ApiError && customer.error.status === 404)) {
    return (
      <Card>
        {customer.error instanceof ApiError && customer.error.status === 404
          ? <EmptyState title="Customer not found" icon={<UsersRound size={22} />} />
          : <QueryNotice query={customer} resource="this customer" />}
        <Link to="/customers" className="btn btn-secondary">Back to customers</Link>
      </Card>
    );
  }

  const c = customer.data.customer;
  const s = summary.data?.summary;
  const Heading = mobile ? 'h1' : 'h2';
  return (
    <div className="space-y-4 animate-fade-rise">
      <QueryNotice query={customer} resource="this customer" />
      <Card padded={false} className="customer-identity">
        <div className="customer-contact">
          <AvatarChip name={c.name} size={54} />
          <div className="min-w-0">
            <Heading className="text-[23px]">{c.name}</Heading>
            <div className="customer-meta">
              {!c.isActive && <Badge>Inactive</Badge>}
              <span><Phone aria-hidden size={14} /> {c.phone || 'No phone number'}</span>
              <span>
                <CalendarDays aria-hidden size={14} />
                Added {formatDateMedium(new Date(c.createdAt).toISOString().slice(0, 10))}
              </span>
            </div>
          </div>
          <div className="customer-actions">
            <Button size="sm" onClick={() => { update.reset(); setEditOpen(true); }}>
              <Pencil size={15} aria-hidden /> Edit
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} aria-hidden /> Remove
            </Button>
          </div>
          {c.notes && <p className="customer-notes">{c.notes}</p>}
        </div>
        {(summary.isPaused || summary.isError) && (
          <div className="px-4 pt-4"><QueryNotice query={summary} resource="customer totals" /></div>
        )}
        {summary.isLoading && <div className="p-5"><Skeleton className="h-16" /></div>}
        {s && <CustomerTotals summary={s} />}
      </Card>
      <Card padded={false} className="customer-history">
        <div className="customer-history-title">
          <h2>Transaction history</h2>
          {s && (
            <p className="inline-flex flex-wrap items-center gap-2 text-[13px] text-content-2">
              <span className="tabular-nums">{formatNumber(s.totalTransactions)} total</span>
              <Badge tone="success"><CircleCheck size={13} aria-hidden />{formatNumber(s.completedCount)} done</Badge>
              {s.pendingCount > 0 && <Badge tone="warning">{formatNumber(s.pendingCount)} pending</Badge>}
            </p>
          )}
        </div>
        {(transactions.isError || transactions.isPaused) && (
          <div className="px-4"><QueryNotice query={transactions} resource="transactions" /></div>
        )}
        {transactions.isLoading && <div className="p-5"><LoadingRows /></div>}
        {transactions.data && (transactions.data.items.length === 0 ? (
          <EmptyState
            icon={<Receipt size={22} />}
            title="No transactions yet"
            description="Ledger rows linked to this customer will appear here."
          />
        ) : (
          <TransactionHistory customer={c} data={transactions.data} />
        ))}
      </Card>

      <CustomerFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        defaultValues={{ name: c.name, phone: c.phone ?? '', notes: c.notes ?? '' }}
        onSubmit={(v) => update.mutate(v)}
        submitting={update.isPending}
        paused={update.isPaused}
        error={update.error instanceof ApiError ? update.error.message : null}
        isEdit
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title={`Remove ${c.name}?`}
        description="Past transactions stay in the ledger with the name recorded at the time."
        confirmLabel="Remove customer"
        destructive
        loading={remove.isPending}
      />
    </div>
  );
}

function CustomerTotals({ summary }: { summary: CustomerSummary }) {
  const amounts: { label: string; value: number; currency: CurrencyKey }[] = [
    { label: 'Total INR', currency: 'INR', value: summary.totalInr },
    { label: 'Total USDT', currency: 'USDT', value: summary.totalUsdt },
    { label: 'Final RUB', currency: 'RUB', value: summary.totalRub },
    { label: 'Extras', currency: 'EXTRAS', value: summary.totalExtras },
  ];
  // Use the widest amount to scale all four figures together.
  const digits = Math.max(...amounts.map(({ value, currency }) => formatMoney(value, currency).length));
  const fontSize = `clamp(13px, ${155 / digits}cqi, 25px)`;
  return (
    <dl className="customer-totals" aria-label="All-time totals" data-long={digits > 15}>
      {amounts.map(({ label, currency, value }) => (
        <div key={currency}>
          <dt>{label}</dt>
          <dd className="num" style={{ fontSize }}>
            <NumberFlow value={value} currency={currency} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

const statusLabel = {
  COMPLETED: { text: 'Completed', tone: 'success' },
  READY: { text: 'Ready', tone: 'warning' },
  INCOMPLETE: { text: 'Incomplete', tone: 'neutral' },
} as const;

function TransactionHistory({ customer, data }: { customer: Customer; data: ListResponse<Transaction> }) {
  return (
    <>
      <div className="customer-row customer-head" aria-hidden>
        <span>Date and name</span>
        <span>INR</span>
        <span>USDT</span>
        <span>Final RUB</span>
        <span>Status</span>
      </div>
      <ul className="divide-y divide-line" aria-label="Transactions, newest first">
        {data.items.map((t) => {
          const status = statusLabel[t.status];
          return (
            <li key={t.id}>
              <Link
                className="customer-row"
                to={t.date ? '/ledger?date=' + t.date : '#'}
                aria-disabled={!t.date}
                onClick={(e) => { if (!t.date) e.preventDefault(); }}
              >
                <span className="min-w-0">
                  <span className="block font-semibold tabular-nums">
                    {t.date ? formatDateMedium(t.date) : '—'}
                  </span>
                  <span className="text-xs text-content-3">{t.customerNameSnapshot || customer.name}</span>
                </span>
                <span className="num"><span className="sr-only">INR </span>{t.inrAmount == null ? '—' : formatMoney(t.inrAmount, 'INR')}</span>
                <span className="num"><span className="sr-only">USDT </span>{t.usdtAmount == null ? '—' : formatMoney(t.usdtAmount, 'USDT')}</span>
                <span className="num"><span className="sr-only">Final RUB </span>{t.finalRubAmount == null ? '—' : formatMoney(t.finalRubAmount, 'RUB')}</span>
                <Badge tone={status.tone}>{status.text}</Badge>
                {t.date && <ChevronRight aria-hidden size={15} />}
              </Link>
            </li>
          );
        })}
      </ul>
      {data.items.length < data.total && (
        <p className="p-4 text-xs text-content-3">Showing the latest {data.items.length} of {formatNumber(data.total)} transactions.</p>
      )}
    </>
  );
}

function CustomerFormModal({
  open, onClose, onSubmit, submitting, paused, error, defaultValues, isEdit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: CustomerCreateInput) => void;
  submitting: boolean;
  paused: boolean;
  error: string | null;
  defaultValues?: Partial<CustomerCreateInput>;
  isEdit?: boolean;
}) {
  const form = useId();
  const {
    register, handleSubmit, reset, formState: { errors },
  } = useForm<CustomerCreateInput>({
    resolver: zodResolver(customerCreateSchema),
    defaultValues,
  });

  const { name = '', phone = '', notes = '' } = defaultValues ?? {};
  useEffect(() => {
    if (open) reset({ name, phone, notes });
  }, [open, reset, name, phone, notes]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit customer' : 'Add customer'}
      description={isEdit ? 'A new name applies to future rows. Past transactions keep their original name.' : undefined}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} data-close>Cancel</Button>
          <Button type="submit" form={form} variant="primary" loading={submitting}>
            {isEdit ? 'Save changes' : 'Add customer'}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {error && <div role="alert" className="rounded-md p-3 text-[13px] bg-danger-soft text-danger">{error}</div>}
        {paused && <p role="status" className="text-[13px] text-warning">Waiting for a connection to save.</p>}
        <div>
          <Label htmlFor="c-name" required>Name</Label>
          <Input
            id="c-name" required autoComplete="off"
            invalid={Boolean(errors.name)} aria-describedby="c-name-feedback" {...register('name')}
          />
          <div id="c-name-feedback"><FieldError>{errors.name?.message}</FieldError></div>
        </div>
        <div>
          <Label htmlFor="c-phone">Phone</Label>
          <Input
            id="c-phone" type="tel" inputMode="tel" autoComplete="off"
            invalid={Boolean(errors.phone)} aria-describedby="c-phone-feedback" {...register('phone')}
          />
          <div id="c-phone-feedback"><FieldError>{errors.phone?.message}</FieldError></div>
        </div>
        <div>
          <Label htmlFor="c-notes">Notes</Label>
          <Textarea
            id="c-notes" rows={3} className="block"
            aria-invalid={Boolean(errors.notes)} aria-describedby="c-notes-feedback" {...register('notes')}
          />
          <div id="c-notes-feedback">
            <FieldError>{errors.notes?.message}</FieldError>
            <Hint>Customer notes are included in your JSON backups.</Hint>
          </div>
        </div>
      </form>
    </Modal>
  );
}
