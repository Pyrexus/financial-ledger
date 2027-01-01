import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect,
  useMemo, useRef, useState, type ReactNode, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from './primitives';
import './overlays.css';

const focusable = 'a[href], input, select, textarea, button, [tabindex]:not([tabindex="-1"])';

/** Only the top layer owns Escape and Tab, including an image opened from a note. */
export function useDialog(open: boolean, panel: RefObject<HTMLElement>, onClose: () => void) {
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });

  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const trigger = document.activeElement as HTMLElement | null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const visible = () => Array.from(el.querySelectorAll<HTMLElement>(focusable))
      .filter(item => item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length);
    const targets = visible();
    const first = targets.find(item => item.matches('input:not([type="file"]), textarea, select'))
      ?? targets.find(item => item.hasAttribute('data-close')) ?? targets[0] ?? el;
    first.focus({ preventScroll: true });

    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      const stack = document.querySelectorAll('[aria-modal="true"]');
      if (stack[stack.length - 1] !== el) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const items = visible();
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0 || (event.shiftKey ? i === 0 : i === items.length - 1)) {
        event.preventDefault();
        (items[event.shiftKey ? items.length - 1 : 0] ?? panel.current)?.focus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previous;
      trigger?.focus?.({ preventScroll: true });
    };
  }, [open, panel]);
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialog(open, panelRef, onClose);
  if (!open) return null;
  return createPortal(
    <div className="modal-stage">
      <div className="modal-shade" onClick={onClose} aria-hidden />
      <div ref={panelRef} role="dialog" tabIndex={-1} aria-modal="true" aria-label={title}
        aria-describedby={description ? id : undefined} data-size={size} className="modal-panel elevated-glass">
        <div className="modal-head">
          <div className="min-w-0">
            <h2>{title}</h2>
            {description && <p id={id} className="mt-1.5 text-[13.5px] text-content-2 leading-relaxed">{description}</p>}
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Dismiss dialog" onClick={onClose}>
            <X size={19} />
          </Button>
        </div>
        {children && <div className="modal-body">{children}</div>}
        {footer && <div className="modal-buttons">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  destructive, loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open} onClose={onClose} title={title} description={description} size="sm"
      footer={<>
        <Button variant="ghost" onClick={onClose} data-close>{cancelLabel}</Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </>}
    />
  );
}

/** Measure the real panel, including async suggestions, before choosing a side. */
export function Popover({
  open, onClose, anchorRef, children, align = 'end', width = 300, label, focusOnOpen = true,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement>;
  children: ReactNode;
  align?: 'start' | 'end';
  width?: number;
  label: string;
  focusOnOpen?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!open || !anchor || !panel) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const w = Math.min(width, document.documentElement.clientWidth - 24);
      const edge = window.visualViewport?.offsetTop ?? 0;
      const bottom = edge + (window.visualViewport?.height ?? window.innerHeight);
      const above = r.top - edge - 20;
      const below = bottom - r.bottom - 20;
      const up = below < panel.scrollHeight && above > below;
      const max = Math.max(80, up ? above : below);
      const top = up ? r.top - 8 - Math.min(max, panel.offsetHeight) : r.bottom + 8;
      const left = Math.min(document.documentElement.clientWidth - w - 12,
        Math.max(12, align === 'end' ? r.right - w : r.left));
      Object.assign(panel.style, {
        top: Math.max(top, edge + 8) + 'px', left: left + 'px',
        width: w + 'px', maxHeight: max + 'px',
        transformOrigin: (align === 'end' ? 'right ' : 'left ') + (up ? 'bottom' : 'top'),
      });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    observer.observe(anchor);
    if (focusOnOpen) {
      const target = panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel.querySelector<HTMLElement>(focusable);
      (target ?? panel).focus({ preventScroll: true });
    }
    const outside = (event: Event) => {
      if (!panel.contains(event.target as Node) && !anchor.contains(event.target as Node)) close.current();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      close.current();
      if (focusOnOpen) anchor.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [open, align, width, anchorRef, focusOnOpen]);

  if (!open) return null;
  return createPortal(
    <div ref={panelRef} tabIndex={-1} role="dialog" aria-label={label}
      className="popover-panel elevated-glass" style={{ width }}>
      {children}
    </div>,
    document.body,
  );
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
  duration?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  toast: (t: Omit<Toast, 'id'>) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
      const duration = t.duration ?? (t.tone === 'danger' ? 7000 : 3800);
      if (duration > 0) window.setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          className="toast-stack no-print" aria-label="Notifications"
          role="region"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <ToastCard key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const tone = toast.tone ?? 'neutral';
  const Icon = { success: CircleCheck, danger: CircleAlert, warning: TriangleAlert, info: Info, neutral: Info }[tone];
  return (
    <div className="toast-card elevated-glass" role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={19} aria-hidden style={{ color: tone === 'neutral' ? 'var(--text-3)' : 'var(--' + tone + ')' }} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{toast.title}</p>
        {toast.description && <p className="mt-0.5 text-[13px] text-content-2">{toast.description}</p>}
      </div>
      {toast.action && (
        <button type="button" onClick={() => { toast.action?.onClick(); onDismiss(); }}
          className="text-[13px] font-semibold text-accent hover:underline shrink-0 px-1 min-h-8">
          {toast.action.label}
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="Dismiss"
        className="shrink-0 text-content-3 hover:text-content-1 h-8 w-8 grid place-items-center rounded">
        <X size={16} />
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
