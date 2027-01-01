/**
 * A draft belongs to its focused input. A Dexie live update must never
 * replace a partial number or a name while the user is still typing.
 */
import { memo, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { CloudAlert, FileText, Paperclip, StickyNote } from 'lucide-react';
import { LIMITS } from '../../../shared/constants';

export interface CellCoords {
  row: number;
  col: number;
}

interface BaseCellProps {
  coords: CellCoords;
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  onKeyGrid: (e: KeyboardEvent<HTMLElement>, coords: CellCoords) => void;
}

/**
 * The picker is portalled outside the grid. Send a selected name directly
 * to its active editor so it cannot be overwritten by a later blur.
 */
const PICK_CUSTOMER = 'ledger:customer-selected';

export function acceptCustomerName(input: HTMLInputElement, name: string) {
  input.dispatchEvent(new CustomEvent(PICK_CUSTOMER, { detail: name }));
}

function parseMoney(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.\-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

function displayMoney(v: number | null): string {
  if (v === null || v === undefined) return '';
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type EditorProps = BaseCellProps & {
  display: string;
  raw: string;
  commit: (draft: string) => void;
  numeric?: boolean;
  placeholder?: string;
  maxLength?: number;
  onOpenPicker?: (input: HTMLInputElement) => void;
};

function Editor({
  display, raw, commit, coords, label, numeric, placeholder, maxLength,
  disabled, invalid, onKeyGrid, onOpenPicker,
}: EditorProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const editor = useRef<HTMLInputElement>(null);
  const editing = draft !== null;
  // Focusing a money field swaps the formatted amount for its raw value.
  // Select after that render so typing replaces the amount on arrow entry.
  useLayoutEffect(() => {
    if (numeric && editing && document.activeElement === editor.current) editor.current?.select();
  }, [editing, numeric]);
  const dirty = useRef(false);
  const accept = useRef((event: Event) => {
    dirty.current = false;
    setDraft((event as CustomEvent<string>).detail);
  });

  // Enter can trigger a synchronous blur when focus moves to the next row.
  // Save at most once and let Escape discard without a write.
  function flush() {
    if (!dirty.current || draft === null) return;
    dirty.current = false;
    commit(draft);
  }

  return (
    <input
      ref={editor}
      type="text"
      inputMode={numeric ? 'decimal' : undefined}
      autoComplete="off"
      maxLength={maxLength}
      disabled={disabled}
      data-cell={coords.row + '-' + coords.col}
      data-wide={numeric && display.length > 11 || undefined}
      aria-label={label}
      aria-invalid={invalid || undefined}
      role={onOpenPicker ? 'combobox' : undefined}
      aria-autocomplete={onOpenPicker ? 'list' : undefined}
      aria-expanded={onOpenPicker ? false : undefined}
      aria-keyshortcuts={onOpenPicker ? 'Alt+ArrowDown' : undefined}
      value={draft ?? display}
      placeholder={placeholder}
      title={invalid ? 'Required to mark the order done' : (draft ?? display) || undefined}
      onChange={(e) => {
        dirty.current = true;
        setDraft(e.currentTarget.value);
        // A dismissed picker can be reopened by typing without leaving the field.
        if (onOpenPicker && !e.currentTarget.hasAttribute('data-picker-open')) {
          onOpenPicker(e.currentTarget);
        }
      }}
      onFocus={(e) => {
        const input = e.currentTarget;
        setDraft(raw);
        if (onOpenPicker) {
          input.addEventListener(PICK_CUSTOMER, accept.current);
          onOpenPicker(input);
        }
      }}
      onBlur={(e) => {
        e.currentTarget.removeEventListener(PICK_CUSTOMER, accept.current);
        flush();
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') {
          dirty.current = false;
          e.currentTarget.blur();
          return;
        }
        if (e.altKey && e.key === 'ArrowDown' && onOpenPicker) {
          e.preventDefault();
          onOpenPicker(e.currentTarget);
          return;
        }
        if (e.key === 'Enter') flush();
        onKeyGrid(e, coords);
      }}
      className={numeric ? 'ledger-input ledger-amount num' : 'ledger-input'}
    />
  );
}

export const MoneyCell = memo(function MoneyCell({
  value,
  onCommit,
  placeholder = '—',
  ...props
}: BaseCellProps & {
  value: number | null;
  onCommit: (next: number | null) => void;
  placeholder?: string;
}) {
  return (
    <Editor
      {...props}
      numeric
      placeholder={placeholder}
      display={displayMoney(value)}
      raw={value == null ? '' : String(value)}
      commit={(draft) => {
        const parsed = parseMoney(draft);
        const clamped =
          parsed !== null ? Math.max(-LIMITS.moneyMax, Math.min(LIMITS.moneyMax, parsed)) : null;
        if (clamped !== value) onCommit(clamped);
      }}
    />
  );
});

export const TextCell = memo(function TextCell({
  value, onCommit, ...props
}: BaseCellProps & {
  value: string | null;
  onCommit: (next: string | null) => void;
  placeholder?: string;
  maxLength?: number;
  onOpenPicker?: (input: HTMLInputElement) => void;
}) {
  return (
    <Editor
      {...props}
      raw={value ?? ''}
      display={value ?? ''}
      commit={(draft) => {
        const next = draft.trim() || null;
        if (next !== value) onCommit(next);
      }}
    />
  );
});

export const NoteButton = memo(function NoteButton({
  hasNote, hasAttachments, onClick, buttonRef, describedBy,
}: {
  hasNote: boolean;
  hasAttachments?: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  describedBy?: string;
}) {
  const active = hasNote || Boolean(hasAttachments);
  const Icon = hasAttachments ? Paperclip : hasNote ? FileText : StickyNote;
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={active ? 'Edit note & media' : 'Add note'}
      aria-describedby={describedBy}
      title={hasAttachments ? 'Note with screenshots attached' : active ? 'Edit note' : 'Add note'}
      className="ledger-row-action ledger-note"
      data-active={active}
    >
      <Icon size={17} aria-hidden />
      {active && <span className="ledger-note-dot" aria-hidden />}
    </button>
  );
});

export function statusLabel(status: 'INCOMPLETE' | 'READY' | 'COMPLETED'): string {
  return status === 'COMPLETED' ? 'Completed' : status === 'READY' ? 'Ready' : 'Incomplete';
}

export function RowSyncIndicator({
  syncStatus, error,
}: {
  syncStatus: string;
  error?: string | null;
}) {
  if (syncStatus === 'SYNCED') return null;
  if (syncStatus === 'SYNC_FAILED') {
    return (
      <span
        role="img"
        className="ledger-sync-error"
        title={error ?? 'Sync failed'}
        aria-label={error ? 'Sync failed. ' + error : 'Sync failed'}
      >
        <CloudAlert size={15} aria-hidden />
      </span>
    );
  }

  const local = syncStatus === 'LOCAL_ONLY';
  const label = local ? 'Saved on this device' : 'Waiting to sync';
  return (
    <span
      role="img"
      title={label}
      aria-label={label}
      className="ledger-sync-dot"
      data-local={local}
    />
  );
}
