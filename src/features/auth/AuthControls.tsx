import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from 'lucide-react';
import { forwardRef, useState, type ReactNode } from 'react';
import type { FieldError as ValidationError } from 'react-hook-form';
import { LIMITS } from '../../../shared/constants';
import { Button, FieldError, Input, Label, type InputProps } from '../../components/ui/primitives';

interface AuthFieldProps extends InputProps {
  id: string;
  type: 'email' | 'password' | 'text';
  label: string;
  error?: ValidationError;
  hint?: ReactNode;
  action?: ReactNode;
}

export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(function AuthField(
  { id, type, label, error, hint, action, ...input },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  const Icon = password ? LockKeyhole : type === 'email' ? Mail : UserRound;
  const Visibility = visible ? EyeOff : Eye;
  const helpId = id + '-help';
  const message = type === 'email' && error?.type === 'too_small'
    ? 'Enter a valid email address'
    : error?.message;

  return (
    <div className="auth-field">
      <Label htmlFor={id}>{label}</Label>
      <div className="auth-input">
        <Icon size={18} aria-hidden />
        <Input
          id={id}
          ref={ref}
          type={visible ? 'text' : type}
          required
          invalid={Boolean(error)}
          aria-describedby={error || hint ? helpId : undefined}
          {...input}
        />
        {password && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-controls={id}
          >
            <Visibility size={18} aria-hidden />
          </button>
        )}
      </div>
      {action}
      {(error || hint) && (
        <div id={helpId}>
          {error ? <FieldError>{message}</FieldError> : hint}
        </div>
      )}
    </div>
  );
});

export function PasswordHint({ password }: { password: string }) {
  let score = 0;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'];
  const tone = score <= 1 ? 'danger' : score <= 3 ? 'warning' : 'success';

  return (
    <div className="auth-hint">
      At least {LIMITS.passwordMin} characters
      {password && (
        <span className="auth-strength" data-tone={tone}>
          <span aria-hidden><span style={{ transform: `scaleX(${(score + 1) / labels.length})` }} /></span>
          <span className="sr-only">Password strength</span>
          {labels[score]}
        </span>
      )}
    </div>
  );
}

export function AuthNotice({ tone = 'danger', children }: {
  tone?: 'danger' | 'warning' | 'success';
  children: ReactNode;
}) {
  if (!children) return null;
  const Icon = tone === 'success' ? CircleCheck : CircleAlert;
  return (
    <div className="auth-notice" role={tone === 'success' ? 'status' : 'alert'} data-tone={tone}>
      <Icon size={18} aria-hidden />
      <p>{children}</p>
    </div>
  );
}

export function AuthSubmit({ busy, pending, children }: {
  busy: boolean;
  pending: string;
  children: ReactNode;
}) {
  return (
    <Button type="submit" variant="primary" size="lg" loading={busy} aria-live="polite">
      {busy ? pending : children}
      {!busy && <ArrowRight size={18} aria-hidden />}
    </Button>
  );
}
