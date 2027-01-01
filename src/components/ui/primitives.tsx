import { Check, ChevronDown, CircleAlert, Inbox, LoaderCircle } from 'lucide-react';
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../../lib/cn';

/* ------------------------------------------------------------- Button ---- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const variants = {
  primary: 'btn-primary', secondary: 'btn-secondary', subtle: 'btn-subtle',
  danger: 'btn-danger', ghost: 'btn-ghost',
};
const sizes = { sm: 'btn-sm', md: 'btn-md', lg: 'btn-lg', icon: 'btn-icon' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', loading, disabled, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn('btn', sizes[size], variants[variant], className)}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin-slow" size={17} aria-hidden />}
      {children}
    </button>
  );
});

/* -------------------------------------------------------------- Input ---- */

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn('field h-11 px-3', className)}
      {...props}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return (
      <div className="relative min-w-0">
        <select
          {...props}
          ref={ref}
          className={cn('field h-11 min-w-0 appearance-none truncate pl-3 pr-9', className)}
        />
        <ChevronDown
          aria-hidden
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
        />
      </div>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn('field px-3 py-2.5 resize-none', className)}
        {...props}
      />
    );
  },
);

/* ------------------------------------------------------------- Labels ---- */

export function Label({
  children,
  htmlFor,
  required,
  className,
}: {
  children: ReactNode;
  htmlFor?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn('block text-[13px] font-medium text-[var(--text-2)] mb-1.5', className)}
    >
      {children}
      {required && <span className="text-[var(--danger)] ml-0.5">*</span>}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-[12.5px] text-[var(--danger)] leading-snug">
      {children}
    </p>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 text-[12.5px] text-[var(--text-3)] leading-snug">{children}</p>;
}

/* ----------------------------------------------------------- Checkbox ---- */

/**
 * Large custom checkbox (16 s7.4). 24px box inside a 44px hit area so it is
 * comfortably tappable on a phone without bloating row height.
 */
export function Checkbox({
  checked,
  onChange,
  disabled,
  label,
  tone = 'accent',
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  tone?: 'accent' | 'success';
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('check-control', className)}
      data-tone={tone}
    >
      <span><Check size={15} aria-hidden /></span>
    </button>
  );
}

/* -------------------------------------------------------------- Badge ---- */

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-2)] text-[var(--text-2)] border-[var(--border)]',
  success: 'bg-[var(--success-soft)] text-[var(--success)] border-transparent',
  warning: 'bg-[var(--warning-soft)] text-[var(--warning)] border-transparent',
  danger: 'bg-[var(--danger-soft)] text-[var(--danger)] border-transparent',
  info: 'bg-[var(--info-soft)] text-[var(--info)] border-transparent',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border',
        'text-[11.5px] font-medium tracking-[0.01em] whitespace-nowrap',
        BADGE_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Dot({ tone = 'neutral' }: { tone?: BadgeTone }) {
  const color =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'warning'
        ? 'var(--warning)'
        : tone === 'danger'
          ? 'var(--danger)'
          : tone === 'info' || tone === 'accent'
            ? 'var(--accent)'
            : 'var(--text-3)';
  return (
    <span
      aria-hidden
      className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
      style={{ background: color }}
    />
  );
}

/* --------------------------------------------------------------- Card ---- */

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return <div className={cn('card', padded && 'p-4 sm:p-5', className)}>{children}</div>;
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3">
      <div className="min-w-0">
        <h2 className="text-[17px] sm:text-[18px]">{title}</h2>
        {subtitle && <p className="text-[13px] text-[var(--text-3)] mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------- States ---- */

export function Spinner({ className }: { className?: string }) {
  return (
    <LoaderCircle aria-hidden className={cn('animate-spin-slow h-5 w-5 text-accent', className)} />
  );
}

/** Designed empty state - never an unstyled blank area (16 s6). */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center px-6 py-14', className)}>
      <div aria-hidden className="mb-4 h-12 w-12 grid place-items-center rounded-2xl bg-accent-soft text-accent">
        {icon ?? <Inbox size={23} />}
      </div>
      <p className="font-display text-[17px]">{title}</p>
      {description && (
        <p className="mt-1.5 text-[13.5px] text-[var(--text-3)] max-w-[42ch] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4 w-full', className)} />;
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-center text-center px-6 py-12">
      <div className="mb-3 h-12 w-12 grid place-items-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
        <CircleAlert size={23} />
      </div>
      <p className="text-[15px] font-semibold text-[var(--text-1)]">{title}</p>
      {description && (
        <p className="mt-1.5 text-[13.5px] text-[var(--text-3)] max-w-[42ch]">{description}</p>
      )}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Divider ---- */

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-[var(--border)]', className)} />;
}
