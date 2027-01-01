/** Offline suggestions stay anchored to the active, editable name input. */
import {
  useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react';
import { Link2, UserRoundPlus } from 'lucide-react';
import type { LocalCustomer, LocalTransaction } from '../../../shared/types';
import { useSession } from '../../hooks/use-session';
import { Popover } from '../../components/ui/overlays';
import { AvatarChip } from '../../components/ui/shell-primitives';
import { createCustomerLocal, searchCustomersLocal } from '../../offline/ledger-repo';
import { acceptCustomerName } from './cells';

interface CustomerPickerProps {
  state: { row: LocalTransaction; anchor: HTMLElement } | null;
  onClose: () => void;
  onPick: (customer: LocalCustomer) => void;
}

export function CustomerPicker({ state, ...events }: CustomerPickerProps) {
  if (!state) return null;
  const input = state.anchor instanceof HTMLInputElement
    ? state.anchor
    : state.anchor.querySelector('input');
  if (!input) return null;
  return <Suggestions key={state.row.id} input={input} row={state.row} {...events} />;
}

function Suggestions({
  input, row, onClose, onPick,
}: Omit<CustomerPickerProps, 'state'> & { input: HTMLInputElement; row: LocalTransaction }) {
  const { db, user } = useSession();
  const anchorRef = useMemo(() => ({ current: input }), [input]);
  const listId = useId();
  const [search, setSearch] = useState<{ query: string; items: LocalCustomer[] }>();
  const [active, setActive] = useState(-1);
  const [error, setError] = useState('');
  const creating = useRef(false);

  // Only this popover re-renders while searching. A draft does not need to
  // be saved, or passed through the page and every row, to update matches.
  const subscribe = useCallback((notify: () => void) => {
    input.addEventListener('input', notify);
    return () => input.removeEventListener('input', notify);
  }, [input]);
  const query = useSyncExternalStore(subscribe, () => input.value).trim();

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    setError('');
    setActive(-1);
    void searchCustomersLocal(db, query, 6).then((items) => {
      if (!cancelled) setSearch({ query, items });
    }).catch(() => {
      if (!cancelled) setError('Could not load customers on this device.');
    });
    return () => { cancelled = true; };
  }, [db, query]);

  const ready = search?.query === query;
  const items = ready ? search.items : [];
  const linkedName = row.customerId && row.customerNameSnapshot?.trim().toLowerCase() === query.toLowerCase();
  const canCreate = ready && !linkedName && query.length >= 2 &&
    !items.some((customer) => customer.name.toLowerCase() === query.toLowerCase());
  const count = items.length + Number(canCreate);
  const visible = Boolean(count || error || (ready && query && !linkedName));
  const selected = active < count ? active : -1;

  async function pick(index: number) {
    if (creating.current) return;
    let customer = items[index];
    if (!customer && index === items.length && canCreate && db && user) {
      creating.current = true;
      try {
        customer = await createCustomerLocal(db, user.id, { name: query });
      } catch {
        setError('Could not create that customer. Try again.');
        return;
      } finally {
        creating.current = false;
      }
    }
    if (!customer || input !== document.activeElement || query !== input.value.trim()) return;
    acceptCustomerName(input, customer.name);
    onPick(customer);
  }

  useLayoutEffect(() => {
    input.setAttribute('data-picker-open', '');
    input.addEventListener('blur', onClose);
    return () => {
      input.removeEventListener('blur', onClose);
      input.removeAttribute('data-picker-open');
      input.removeAttribute('aria-controls');
      input.removeAttribute('aria-activedescendant');
      input.setAttribute('aria-expanded', 'false');
    };
  }, [input, onClose]);

  useLayoutEffect(() => {
    input.setAttribute('aria-expanded', String(visible));
    if (visible) input.setAttribute('aria-controls', listId);
    else input.removeAttribute('aria-controls');
    if (selected >= 0) {
      const id = listId + '-' + selected;
      input.setAttribute('aria-activedescendant', id);
      document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }

    // Plain arrows and Enter belong to the grid until Alt+Down explicitly
    // moves the virtual focus into the list. DOM focus stays in the input.
    function onKey(e: KeyboardEvent) {
      if (e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowDown' && (e.altKey || selected >= 0)) {
        if (count) setActive((selected + 1) % count);
      } else if (e.key === 'ArrowUp' && selected >= 0) {
        setActive((selected + count - 1) % count);
      } else if (e.key === 'Enter' && selected >= 0) {
        void pick(selected);
      } else if (e.key === 'Escape' && selected >= 0) {
        onClose();
      } else {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    }

    input.addEventListener('keydown', onKey);
    return () => input.removeEventListener('keydown', onKey);
  });

  if (!visible) return null;

  return (
    <Popover
      open
      onClose={onClose}
      anchorRef={anchorRef}
      align="start"
      width={296}
      focusOnOpen={false}
      label="Customer suggestions"
    >
      <div className="ledger-customer-picker" onMouseDown={(e) => e.preventDefault()}>
        <div id={listId} role="listbox" aria-label="Customers" className="ledger-suggestions">
          {items.map((customer, i) => (
            <button
              key={customer.id}
              id={listId + '-' + i}
              type="button"
              role="option"
              aria-selected={selected === i}
              tabIndex={-1}
              onClick={() => void pick(i)}
            >
              <AvatarChip name={customer.name} size="sm" />
              <span className="ledger-suggestion-name">
                <span>{customer.name}</span>
                {customer.phone && <small>{customer.phone}</small>}
              </span>
              {row.customerId === customer.id && <Link2 size={15} aria-label="Linked customer" />}
            </button>
          ))}
          {canCreate && (
            <button
              id={listId + '-' + items.length}
              type="button"
              role="option"
              aria-selected={selected === items.length}
              tabIndex={-1}
              onClick={() => void pick(items.length)}
              className="ledger-create-customer"
            >
              <UserRoundPlus size={17} aria-hidden />
              <span>Create “{query}”</span>
            </button>
          )}
        </div>
        {error ? (
          <p className="ledger-picker-error" role="alert">{error}</p>
        ) : count === 0 ? (
          <p className="ledger-picker-hint">No matching customers</p>
        ) : (
          <p className="ledger-picker-hint">
            <span>Alt + ↓ to choose · Enter to link</span>
            Linking keeps the name recorded on this row.
          </p>
        )}
      </div>
    </Popover>
  );
}
