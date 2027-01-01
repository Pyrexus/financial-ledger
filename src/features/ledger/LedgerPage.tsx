/**
 * The daily ledger screen (06-daily-ledger-specification.txt).
 *
 * Reads come from Dexie live queries (13 s4: NOT TanStack Query), so the
 * table renders instantly from local data and updates the moment a sync
 * reconciles. Writes are local-first and queued.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  CalendarOff, ChevronLeft, ChevronRight, Download, FileText, Keyboard, Pause, Play, Plus,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, computeTotals, isBlankRow, localDateKey, resequence } from '../../../shared/business-rules';
import type { ColumnDefinition, LocalTransaction, NoteAttachment } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { OfflineBanner } from '../../components/SyncStatusPill';
import { Button, EmptyState, Skeleton } from '../../components/ui/primitives';
import { ConfirmDialog, useToast } from '../../components/ui/overlays';
import { StatusBadge } from '../../components/ui/shell-primitives';
import { useSession } from '../../hooks/use-session';
import { apiGet } from '../../lib/api';
import { formatDateMedium } from '../../lib/format';
import {
  addRow,
  deleteRow,
  openLedgerDay,
  restoreRow,
  setDayStatus,
  updateDayDetails,
  updateRow,
} from '../../offline/ledger-repo';
import { useDaySnapshot } from './useDaySnapshot';
import { LedgerTable } from './LedgerTable';
import { TotalsBar } from './TotalsBar';
import { NoteSheet } from './NoteSheet';
import { DayFooterControls } from './DayFooterControls';
import { CustomerPicker } from './CustomerPicker';
import { DatePicker } from './DatePicker';
import './ledger.css';

// The existing repository treats an image or a custom field alone as a
// blank placeholder. Such a row has no server copy and bypasses Trash.
function hasLocalDetailsOnly(row: LocalTransaction) {
  return row.syncStatus === 'LOCAL_ONLY' && isBlankRow(row) &&
    (Boolean(row.attachments?.length) || Object.values(row.customValues ?? {}).some((v) => v != null && v !== ''));
}

export function LedgerPage() {
  const { db, user } = useSession();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const today = localDateKey();
  const date = params.get('date') ?? today;

  const [loading, setLoading] = useState(true);
  const [dayError, setDayError] = useState<string | null>(null);
  const [columns, setColumns] = useState<ColumnDefinition[]>([]);
  const [noteRow, setNoteRow] = useState<LocalTransaction | null>(null);
  const [dayNoteOpen, setDayNoteOpen] = useState(false);
  const [pickerState, setPickerState] = useState<{ row: LocalTransaction; anchor: HTMLElement } | null>(null);
  const [confirmDayOff, setConfirmDayOff] = useState(false);
  const [localDelete, setLocalDelete] = useState<LocalTransaction | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [focusRow, setFocusRow] = useState<{ id: string; trigger: Element | null } | null>(null);

  /* -------------------------------------------------- load / open day */
  // Back and Forward can change the date without unmounting the page.
  useLayoutEffect(() => {
    setDayNoteOpen(false);
    setNoteRow(null);
    setPickerState(null);
    setConfirmDayOff(false);
    setLocalDelete(null);
    setFocusRow(null);
  }, [date]);

  useEffect(() => {
    if (!db || !user) return;
    let cancelled = false;
    setLoading(true);
    setDayError(null);
    void (async () => {
      try {
        await openLedgerDay(db, user.id, date);
      } catch (e) {
        if (!cancelled) setDayError(e instanceof Error ? e.message : 'Could not open this day');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [db, user, date, attempt]);

  /* Column definitions are small and change rarely; cached in memory.
     The API returns a list envelope: { items: [...] }. */
  useEffect(() => {
    void apiGet<{ items: ColumnDefinition[] }>('/api/columns')
      .then((r) => setColumns(r.items ?? []))
      .catch(() => undefined);
  }, []);

  /* ------------------------------------------------- live Dexie reads */
  const { day, rows } = useDaySnapshot(db, date);
  const pendingSync = useLiveQuery(
    async () => (db ? await db.syncQueue.where('status').anyOf('PENDING', 'FAILED').count() : 0),
    [db],
    0,
  );

  // Sr Numbers are always contiguous in display order (07 s2.1).
  const displayRows = useMemo(() => resequence(rows), [rows]);
  const totals = useMemo(() => computeTotals(displayRows), [displayRows]);
  const localDetails = displayRows.filter(hasLocalDetailsOnly);

  const customColumns = useMemo(
    () => (Array.isArray(columns) ? columns.filter((c) => !c.isSystem && c.isActive) : []),
    [columns],
  );

  /* ------------------------------------------------------- handlers */
  const handleEdit = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      if (!db) return;
      void updateRow(db, id, patch).catch(() =>
        toast({ title: 'Could not save that change', tone: 'danger' }),
      );
    },
    [db, toast],
  );

  const handleAddRow = useCallback((fromButton = false) => {
    if (!db || !user || !day) return;
    const trigger = document.activeElement;
    void addRow(db, user.id, day).then((row) => {
      // Enter keeps its current column. The explicit button starts with the name.
      if (fromButton) setFocusRow({ id: row.id, trigger });
    }).catch(() => toast({ title: 'Could not add a row', tone: 'danger' }));
  }, [db, user, day, toast]);

  const addFromButton = useCallback(() => handleAddRow(true), [handleAddRow]);
  useLayoutEffect(() => {
    if (!focusRow) return;
    const index = displayRows.findIndex((row) => row.id === focusRow.id);
    if (index < 0) return;
    if (document.activeElement === focusRow.trigger || document.activeElement === document.body) {
      document.querySelector<HTMLInputElement>('[data-cell="' + index + '-0"]')?.focus({ preventScroll: true });
    }
    setFocusRow(null);
  }, [focusRow, displayRows]);

  const handleDelete = useCallback(
    (id: string, confirmed = false) => {
      if (!db) return;
      const row = displayRows.find((r) => r.id === id);
      if (!row) return;
      if (hasLocalDetailsOnly(row) && !confirmed) {
        setLocalDelete(row);
        return;
      }
      void deleteRow(db, id).then(() => {
        if (row.syncStatus === 'LOCAL_ONLY' && isBlankRow(row)) {
          toast({ title: hasLocalDetailsOnly(row) ? 'Local row deleted' : 'Empty row removed', tone: 'neutral' });
          return;
        }
        toast({
          title: 'Row deleted',
          description: row?.customerNameSnapshot
            ? `${row.customerNameSnapshot} moved to Trash`
            : 'Moved to Trash',
          tone: 'neutral',
          action: {
            label: 'Undo',
            onClick: () => {
              void restoreRow(db, id).catch(() => toast({ title: 'Could not restore this row', tone: 'danger' }));
            },
          },
        });
      }).catch(() => toast({ title: 'Could not delete this row', tone: 'danger' }));
    },
    [db, displayRows, toast],
  );

  const handleDayOff = useCallback(async () => {
    if (!db || !user || !day) return;
    setConfirmDayOff(false);
    const next = day.status === 'DAY_OFF' ? 'TRADING_DAY' : 'DAY_OFF';
    try {
      await setDayStatus(db, user.id, day, next);
    } catch {
      toast({ title: 'Could not change the day status', tone: 'danger' });
      return;
    }
    toast({
      title: next === 'DAY_OFF' ? 'Marked as Day Off' : 'Day reopened',
      description:
        next === 'DAY_OFF'
          ? 'Existing rows are preserved and excluded from trading-day averages.'
          : 'This day is a trading day again.',
      tone: 'info',
    });
  }, [db, user, day, toast]);

  const handleUpdateUsdtRate = useCallback(
    (rate: number) => {
      if (!db || !day) return;
      void updateDayDetails(db, day, { usdtRate: rate }).catch(() =>
        toast({ title: 'Could not save USDT rate', tone: 'danger' }),
      );
    },
    [db, day, toast],
  );

  const handleUpdateUsdtPurchased = useCallback(
    (purchased: number) => {
      if (!db || !day) return;
      void updateDayDetails(db, day, { usdtPurchased: purchased }).catch(() =>
        toast({ title: 'Could not save purchased USDT', tone: 'danger' }),
      );
    },
    [db, day, toast],
  );

  const handleSaveDayNote = useCallback(
    (note: string | null, attachments: NoteAttachment[], showToast = true) => {
      if (!db || !day) return;
      void updateDayDetails(db, day, { note, attachments })
        .then(() => {
          if (showToast) toast({ title: 'Day note updated', tone: 'success' });
        })
        .catch(() => toast({ title: 'Could not save day note', tone: 'danger' }));
    },
    [db, day, toast],
  );

  const handleDownloadPdf = useCallback(async () => {
    setExportingPdf(true);
    try {
      const { generateDayPdf } = await import('../backup/pdf');
      await generateDayPdf(date);
      toast({ title: 'PDF generated', tone: 'success' });
    } catch (e) {
      toast({
        title: 'Could not generate PDF',
        description: e instanceof Error ? e.message : 'PDF export failed',
        tone: 'danger',
      });
    } finally {
      setExportingPdf(false);
    }
  }, [date, toast]);

  const goToDate = (next: string) => {
    if (next === today) setParams({}, { replace: false });
    else setParams({ date: next }, { replace: false });
  };

  const isDayOff = day?.status === 'DAY_OFF';
  const isToday = date === today;
  const hasDayNote = Boolean(day?.note || day?.attachments?.length);
  const ready = day && !dayError && (!loading || displayRows.length > 0);
  // Cached rows can be edited immediately. Wait for the refreshed day record
  // before saving a day-level change against its previous snapshot.
  const canEditDay = ready && !loading;

  return (
    <Page wide>
      <div className="ledger-heading">
        <h1>Daily Ledger</h1>
        <div className="ledger-dates" role="group" aria-label="Ledger date">
          <Button size="icon" variant="ghost" onClick={() => goToDate(addDays(date, -1))} aria-label="Previous day">
            <ChevronLeft size={18} aria-hidden />
          </Button>
          <DatePicker value={date} onChange={goToDate} max={today} />
          <Button size="icon" variant="ghost" onClick={() => goToDate(addDays(date, 1))} aria-label="Next day" disabled={isToday}>
            <ChevronRight size={18} aria-hidden />
          </Button>
        </div>
        {isToday ? (
          <StatusBadge className="ledger-today" tone="accent">Today</StatusBadge>
        ) : (
          <Button size="sm" variant="subtle" className="ledger-jump" onClick={() => goToDate(today)}
            aria-label="Jump to today">Today</Button>
        )}
        <div className="ledger-actions">
          <Button size="sm" loading={exportingPdf} onClick={() => void handleDownloadPdf()}
            title="Download daily ledger PDF" disabled={!ready}>
            {!exportingPdf && <Download size={16} aria-hidden />} PDF
          </Button>
          <Button size="sm" onClick={() => setDayNoteOpen(true)} title="Open day note and media"
            disabled={!canEditDay} aria-haspopup="dialog">
            <FileText size={16} aria-hidden />Day Note
            {hasDayNote && <span className="day-note-dot" role="img" aria-label="Has content" />}
          </Button>
          <Button size="sm" variant={isDayOff ? 'primary' : 'secondary'}
            disabled={!canEditDay} onClick={() => (isDayOff ? void handleDayOff() : setConfirmDayOff(true))}>
            {isDayOff ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
            {isDayOff ? 'Reopen day' : 'Mark Day Off'}
          </Button>
        </div>
      </div>

      <OfflineBanner />
      {dayError ? (
        <div className="card" role="alert">
          <EmptyState
            title="Could not open this day"
            description={dayError}
            action={<Button onClick={() => setAttempt((n) => n + 1)}>Retry</Button>}
          />
        </div>
      ) : !ready ? (
        <LedgerSkeleton />
      ) : (
        <div className={displayRows.length ? 'ledger-with-dock' : undefined}>
          {displayRows.length === 0 ? (
            <div className="card">
              {isDayOff ? (
                <EmptyState
                  icon={<CalendarOff size={23} />}
                  title="Day Off"
                  description="This day stays on your timeline and is excluded from trading-day averages."
                  action={<Button onClick={() => void handleDayOff()}>Reopen as trading day</Button>}
                />
              ) : (
                <EmptyState
                  icon={<Plus size={23} />}
                  title="No transactions yet"
                  description="Add a row to start recording transactions for this day."
                  action={<Button variant="primary" onClick={addFromButton}>Add first row</Button>}
                />
              )}
            </div>
          ) : (
            <>
              {isDayOff && (
                <div role="status" className="day-off-banner">
                  <CalendarOff size={18} aria-hidden />
                  <p><strong>Day Off.</strong> Your rows are preserved. Reopen the day to resume trading.</p>
                </div>
              )}
              {localDetails.length > 0 && (
                <p role="status" className="day-off-banner">
                  {localDetails.length === 1 ? 'Row ' : 'Rows '}
                  {localDetails.map((row) => row.srNumber).join(', ')} saved only on this device.
                  Add a name, an amount or a text note to sync images and custom fields.
                </p>
              )}
              <LedgerTable
                key={date}
                rows={displayRows}
                targetRowId={params.get('row')}
                customColumns={customColumns}
                readOnly={isDayOff}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onAddRow={handleAddRow}
                onOpenNote={setNoteRow}
                onOpenCustomer={(row, anchor) => setPickerState({ row, anchor })}
              />
              {!isDayOff && (
                <div className="ledger-shortcuts no-print">
                  <Keyboard size={17} aria-hidden />
                  <span><kbd>Enter</kbd> in the last row adds another</span>
                  <span><kbd>↑</kbd> <kbd>↓</kbd> Move between rows</span>
                  <span><kbd>Alt</kbd> + <kbd>↓</kbd> Choose a customer</span>
                </div>
              )}
              <TotalsBar key={'totals-' + date} totals={totals} pendingSync={pendingSync}
                onAddRow={isDayOff ? undefined : addFromButton} />
            </>
          )}
          {loading ? (
            <Skeleton className="h-44 mt-5" />
          ) : (
            <DayFooterControls
              day={day}
              readOnly={isDayOff}
              issuedUsdt={totals.totalUsdt}
              onUpdateUsdtRate={handleUpdateUsdtRate}
              onUpdateUsdtPurchased={handleUpdateUsdtPurchased}
              onOpenDayNote={() => setDayNoteOpen(true)}
            />
          )}
        </div>
      )}

      {/* Row Note Sheet */}
      <NoteSheet
        row={noteRow?.date === date ? noteRow : null}
        onClose={() => setNoteRow(null)}
        onAutoSave={(note, attachments) => {
          if (noteRow) handleEdit(noteRow.id, { note, attachments });
        }}
        onSave={(note, attachments) => {
          if (noteRow) handleEdit(noteRow.id, { note, attachments });
          setNoteRow(null);
        }}
      />

      {/* Common Day Note Sheet */}
      <NoteSheet
        open={Boolean(canEditDay && dayNoteOpen)}
        title={`Day Note · ${formatDateMedium(date)}`}
        description="Record closing details or a handover for this day."
        initialNote={day?.note ?? ''}
        initialAttachments={day?.attachments ?? []}
        placeholder="Add day closing summary, reconciliation details, or important reminders for today…"
        onClose={() => setDayNoteOpen(false)}
        onAutoSave={(note, attachments) => {
          handleSaveDayNote(note, attachments, false);
        }}
        onSave={(note, attachments) => {
          handleSaveDayNote(note, attachments, true);
          setDayNoteOpen(false);
        }}
      />

      <CustomerPicker
        state={pickerState}
        onClose={() => setPickerState(null)}
        onPick={(customer) => {
          if (pickerState) {
            handleEdit(pickerState.row.id, {
              customerId: customer.id,
              customerNameSnapshot: customer.name,
            });
          }
          setPickerState(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(localDelete && localDelete.date === date)}
        onClose={() => setLocalDelete(null)}
        onConfirm={() => {
          if (localDelete) handleDelete(localDelete.id, true);
          setLocalDelete(null);
        }}
        title={`Delete row ${localDelete?.srNumber} from this device?`}
        description="This row contains local images or custom fields. Deleting it permanently removes them. You can’t undo this action."
        confirmLabel="Delete row"
        destructive
      />
      <ConfirmDialog
        open={Boolean(canEditDay && confirmDayOff)}
        onClose={() => setConfirmDayOff(false)}
        onConfirm={() => void handleDayOff()}
        title="Mark this day as a Day Off?"
        description={
          displayRows.length > 0
            ? `${displayRows.length} existing row${displayRows.length === 1 ? '' : 's'} will be preserved, and this date will be excluded from trading-day averages.`
            : 'This date will be excluded from trading-day averages.'
        }
        confirmLabel="Mark Day Off"
      />
    </Page>
  );
}

function LedgerSkeleton() {
  return (
    <div className="card p-0 overflow-hidden" aria-busy="true" aria-label="Loading ledger">
      <div className="h-11 bg-[var(--surface-2)] border-b border-[var(--border)]" />
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 h-12 border-b border-[var(--border)] last:border-0">
          <Skeleton className="w-6 h-3.5" />
          <Skeleton className="w-32 h-3.5" />
          <Skeleton className="w-20 h-3.5 ml-auto" />
          <Skeleton className="w-20 h-3.5 hidden sm:block" />
          <Skeleton className="w-20 h-3.5" />
        </div>
      ))}
    </div>
  );
}
