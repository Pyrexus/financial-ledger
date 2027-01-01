/**
 * One set of editable rows for the spreadsheet and the small-screen cards.
 * The ledger page owns every write, including append, undo and note changes.
 */
import {
  memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent,
} from 'react';
import { Link2, Trash2, UserRound } from 'lucide-react';
import { missingCompletionFields } from '../../../shared/business-rules';
import type { ColumnDefinition, LocalTransaction } from '../../../shared/types';
import { useToast } from '../../components/ui/overlays';
import { Checkbox } from '../../components/ui/primitives';
import { AvatarChip } from '../../components/ui/shell-primitives';
import { formatMoney } from '../../lib/format';
import {
  MoneyCell, NoteButton, RowSyncIndicator, TextCell, statusLabel, type CellCoords,
} from './cells';
import './grid.css';

export interface LedgerTableProps {
  rows: LocalTransaction[];
  targetRowId?: string | null;
  customColumns: ColumnDefinition[];
  readOnly?: boolean;
  onEdit: (id: string, patch: Record<string, unknown>) => void;
  onDelete: (id: string) => void;
  onOpenNote: (row: LocalTransaction, anchor: HTMLElement) => void;
  onOpenCustomer: (row: LocalTransaction, anchor: HTMLElement) => void;
  onAddRow: () => void;
}

function toNumber(v: string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const amounts = [
  { field: 'inrAmount', label: 'INR' },
  { field: 'usdtAmount', label: 'USDT' },
  { field: 'finalRubAmount', label: 'Final RUB' },
  { field: 'extrasAmount', label: 'Extras' },
] as const;

function customWidth(c: ColumnDefinition) {
  if (c.type === 'NUMBER' || c.type === 'CURRENCY') return 188;
  return c.type === 'CHECKBOX' ? 112 : c.type === 'LONG_TEXT' ? 208 : 148;
}

function customClass(c: ColumnDefinition) {
  if (c.type === 'CURRENCY' || c.type === 'NUMBER') return 'ledger-number-cell';
  if (c.type === 'CHECKBOX') return 'ledger-check-cell';
  return 'ledger-text-cell';
}

type DeleteMotion = {
  id: string;
  height: number;
  positions: Map<HTMLTableRowElement, number>;
};

export const LedgerTable = memo(function LedgerTable({
  rows, targetRowId, customColumns, readOnly, onEdit, onDelete, onOpenNote, onOpenCustomer, onAddRow,
}: LedgerTableProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const removal = useRef<DeleteMotion | null>(null);
  const pendingFocus = useRef<{ source: HTMLElement; row: number; col: number } | null>(null);
  const columns = useMemo(() => customColumns.filter((c) => c.isActive), [customColumns]);
  const customSpace = columns.reduce((sum, c) => sum + customWidth(c), 0);

  // A recent-entry link should land on the row, without opening its picker
  // or taking focus back from an editor when the live query updates.
  const targetIndex = targetRowId ? rows.findIndex((row) => row.id === targetRowId) : -1;
  const visited = useRef<string | null>(null);
  useEffect(() => {
    if (!targetRowId) {
      visited.current = null;
      return;
    }
    if (targetIndex < 0 || visited.current === targetRowId) return;
    const frame = requestAnimationFrame(() => {
      const target = body.current?.rows[targetIndex];
      if (!target) return;
      visited.current = targetRowId;
      if (document.activeElement?.matches('body, main')) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [targetIndex, targetRowId]);

  const focusCell = useCallback((row: number, col: number) => {
    const input = body.current?.querySelector<HTMLInputElement>('[data-cell="' + row + '-' + col + '"]');
    if (!input || input.disabled) return;
    input.focus({ preventScroll: true });
    input.select();
  }, []);

  // Dexie may render the edited row first and the new row a little later.
  // Wait for that actual row, and never reclaim focus after the user moves on.
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    if (target.source !== document.activeElement || readOnly) {
      pendingFocus.current = null;
    } else if (rows[target.row]) {
      pendingFocus.current = null;
      focusCell(target.row, target.col);
    }
  }, [rows, readOnly, focusCell]);

  const onKeyGrid = useCallback((e: KeyboardEvent<HTMLElement>, { row, col }: CellCoords) => {
    if (e.altKey || e.metaKey || e.ctrlKey || readOnly) return;
    if (e.key !== 'Enter' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const up = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey);
    const next = row + (up ? -1 : 1);
    if (next === rows.length && e.key === 'Enter' && !e.repeat) {
      pendingFocus.current = { source: e.currentTarget, row: next, col };
      onAddRow();
    } else {
      focusCell(next, col);
    }
  }, [rows.length, readOnly, focusCell, onAddRow]);

  // Capture positions only on deletion. Commit immediately and animate the
  // remaining rows into place without deferring the write or cloning inputs.
  const remove = useCallback((id: string) => {
    if (body.current && scroller.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const positions = new Map<HTMLTableRowElement, number>();
      for (const tr of Array.from(body.current.rows)) positions.set(tr, tr.offsetTop);
      removal.current = { id, positions, height: scroller.current.offsetHeight };
    }
    onDelete(id);
  }, [onDelete]);

  useLayoutEffect(() => {
    const prior = removal.current;
    if (!prior || !scroller.current || rows.some((row) => row.id === prior.id)) return;
    removal.current = null;
    const motion = { duration: 190, easing: 'cubic-bezier(.2,.75,.25,1)' };
    for (const [tr, top] of prior.positions) {
      if (!tr.isConnected) continue;
      const delta = top - tr.offsetTop;
      if (delta) tr.animate?.([{ transform: 'translateY(' + delta + 'px)' }, { transform: 'none' }], motion);
    }
    const height = scroller.current.offsetHeight;
    if (height < prior.height) {
      scroller.current.animate?.([{ height: prior.height + 'px' }, { height: height + 'px' }], motion);
    }
  }, [rows]);

  return (
    <div className="card ledger-grid-card">
      <div
        ref={scroller}
        className="ledger-grid-scroll"
        onScroll={(e) => e.currentTarget.toggleAttribute('data-scrolled', e.currentTarget.scrollLeft > 1)}
        onFocusCapture={(e) => {
          const target = e.target;
          requestAnimationFrame(() => {
            if (target === document.activeElement) {
              target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
          });
        }}
      >
        <table
          className="ledger-grid"
          aria-label="Daily transactions"
          style={{ '--ledger-custom-width': customSpace + 'px' } as CSSProperties}
        >
          <colgroup>
            <col className="ledger-sr-width" />
            <col className="ledger-customer-width" />
            <col />
            <col className="ledger-received-width" />
            <col />
            <col />
            <col />
            <col className="ledger-order-width" />
            {columns.map((c) => <col key={c.id} style={{ width: customWidth(c) }} />)}
            <col className="ledger-actions-width" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="ledger-sr-cell">Sr</th>
              <th scope="col" className="ledger-customer-cell">Customer Name</th>
              <th scope="col" className="ledger-number-cell">INR</th>
              <th scope="col" className="ledger-check-cell">Received</th>
              <th scope="col" className="ledger-number-cell">USDT</th>
              <th scope="col" className="ledger-number-cell">Final RUB</th>
              <th scope="col" className="ledger-number-cell">Extras</th>
              <th scope="col" className="ledger-check-cell">Order Done</th>
              {columns.map((c) => (
                <th key={c.id} scope="col" className={customClass(c)} title={c.label}>
                  <span className="ledger-custom-label">{c.label}</span>
                </th>
              ))}
              <th scope="col" className="ledger-action-cell">Note</th>
            </tr>
          </thead>
          <tbody ref={body}>
            {rows.map((row, i) => (
              <LedgerRow
                key={row.id}
                row={row}
                index={i}
                columns={columns}
                readOnly={readOnly}
                onEdit={onEdit}
                onDelete={remove}
                onOpenNote={onOpenNote}
                onOpenCustomer={onOpenCustomer}
                onKeyGrid={onKeyGrid}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

interface LedgerRowProps extends Omit<LedgerTableProps, 'rows' | 'targetRowId' | 'customColumns' | 'onAddRow'> {
  row: LocalTransaction;
  index: number;
  columns: ColumnDefinition[];
  onKeyGrid: (e: KeyboardEvent<HTMLElement>, coords: CellCoords) => void;
}

const LedgerRow = memo(function LedgerRow({
  row, index, columns, readOnly, onEdit, onDelete, onOpenNote, onOpenCustomer, onKeyGrid,
}: LedgerRowProps) {
  const noteRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const { toast } = useToast();
  const [attempted, setAttempted] = useState(false);
  const missing = attempted ? missingCompletionFields(row) : [];
  const ref = ' for row ' + row.srNumber;
  const common = { disabled: readOnly, onKeyGrid };

  useLayoutEffect(() => {
    if (attempted && missing.length === 0) setAttempted(false);
  }, [attempted, missing.length]);

  function toggleDone(done: boolean) {
    // Reuse the shared rule only for feedback. The repository remains the
    // authority for orderDone and status, including changes queued on blur.
    if (done) {
      const required = missingCompletionFields(row);
      if (required.length) {
        const fields = required.map((key) => amounts.find((a) => a.field === key)?.label ?? 'Customer Name');
        setAttempted(true);
        toast({ title: 'Complete row ' + row.srNumber + ' first', description: 'Enter ' + fields.join(', ') + '.', tone: 'warning' });
      }
    }
    onEdit(row.id, { orderDone: done });
  }

  function amountCell({ field, label }: (typeof amounts)[number], col: number) {
    return (
      <td key={field} className="ledger-number-cell">
        <span className="ledger-cell-label" aria-hidden>{label}</span>
        <MoneyCell
          {...common}
          label={label + ref}
          invalid={missing.includes(field)}
          value={row[field]}
          onCommit={(value) => onEdit(row.id, { [field]: value })}
          coords={{ row: index, col }}
        />
      </td>
    );
  }

  function editCustom(key: string, value: string | null) {
    onEdit(row.id, { customValues: { ...row.customValues, [key]: value } });
  }

  return (
    <tr className="ledger-row" data-status={row.status} tabIndex={-1}
      aria-label={'Row ' + row.srNumber} aria-describedby={descriptionId}>
      <td className="ledger-sr-cell">
        <div className="ledger-serial" title={statusLabel(row.status)}>
          <span className="num">{row.srNumber}</span>
          <RowSyncIndicator syncStatus={row.syncStatus} error={row.lastSyncError} />
        </div>
      </td>
      <td className="ledger-customer-cell">
        <div className="ledger-customer">
          {row.customerNameSnapshot ? (
            <AvatarChip size="sm" name={row.customerNameSnapshot} />
          ) : (
            <span className="ledger-empty-avatar" aria-hidden><UserRound size={15} /></span>
          )}
          <TextCell
            {...common}
            value={row.customerNameSnapshot}
            label={'Customer name' + ref}
            invalid={missing.includes('customerNameSnapshot')}
            onCommit={(name) => onEdit(row.id, { customerNameSnapshot: name })}
            coords={{ row: index, col: 0 }}
            placeholder="Customer name"
            maxLength={120}
            onOpenPicker={(input) => onOpenCustomer(row, input)}
          />
          {row.customerId && (
            <span className="ledger-linked" role="img" title="Linked customer" aria-label="Linked customer">
              <Link2 size={12} aria-hidden />
            </span>
          )}
        </div>
      </td>
      {amountCell(amounts[0], 1)}
      <td className="ledger-check-cell ledger-received-cell">
        <label className="ledger-received">
          <Checkbox
            checked={row.inrReceived}
            onChange={(v) => onEdit(row.id, { inrReceived: v })}
            disabled={readOnly}
            label={'INR received' + ref}
          />
          <span className="ledger-cell-label" aria-hidden>Received</span>
        </label>
      </td>
      {amountCell(amounts[1], 2)}
      {amountCell(amounts[2], 3)}
      {amountCell(amounts[3], 4)}
      <td className="ledger-check-cell ledger-order-cell">
        <label className="ledger-order" data-done={row.orderDone}>
          <Checkbox
            tone="success"
            checked={row.orderDone}
            onChange={toggleDone}
            disabled={readOnly}
            label={'Order done' + ref}
            className="ledger-order-check"
          />
          <span aria-hidden>{row.orderDone ? 'Done' : 'Pending'}</span>
        </label>
      </td>
      {columns.map((c, i) => {
        // Custom values are serialized as strings or null, including numbers.
        const value = row.customValues?.[c.key] ?? null;
        const label = c.label + ref;
        const coords = { row: index, col: 5 + i };
        return (
          <td key={c.id} className={'ledger-custom-cell ' + customClass(c)}>
            <span className="ledger-cell-label" aria-hidden>{c.label}</span>
            {c.type === 'CHECKBOX' ? (
              <Checkbox
                checked={value === '1'}
                onChange={(checked) => editCustom(c.key, checked ? '1' : null)}
                disabled={readOnly}
                label={label}
              />
            ) : c.type === 'NUMBER' || c.type === 'CURRENCY' ? (
              <MoneyCell
                {...common}
                value={toNumber(value)}
                onCommit={(v) => editCustom(c.key, v === null ? null : String(v))}
                coords={coords}
                label={label}
              />
            ) : (
              <TextCell
                {...common}
                value={value}
                onCommit={(v) => editCustom(c.key, v)}
                coords={coords}
                maxLength={c.type === 'LONG_TEXT' ? 500 : 200}
                label={label}
              />
            )}
          </td>
        );
      })}
      <td className="ledger-action-cell">
        <span className="sr-only" id={descriptionId}>
          {row.customerNameSnapshot || 'Row ' + row.srNumber} · {rowStatusText(row)}
        </span>
        <div className="ledger-row-actions">
          <NoteButton
            buttonRef={noteRef}
            describedBy={descriptionId}
            hasNote={Boolean(row.note?.trim())}
            hasAttachments={Boolean(row.attachments?.length)}
            onClick={() => noteRef.current && onOpenNote(row, noteRef.current)}
          />
          {!readOnly && (
            <button
              type="button"
              onClick={() => onDelete(row.id)}
              aria-label={'Delete row ' + row.srNumber}
              aria-describedby={descriptionId}
              title="Delete row"
              className="ledger-row-action ledger-delete"
            >
              <Trash2 size={16} aria-hidden />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

export function rowStatusText(row: LocalTransaction): string {
  const parts = [statusLabel(row.status)];
  if (row.inrAmount !== null) parts.push('INR ' + formatMoney(row.inrAmount, 'INR'));
  if (row.usdtAmount !== null) parts.push('USDT ' + formatMoney(row.usdtAmount, 'USDT'));
  return parts.join(' · ');
}
