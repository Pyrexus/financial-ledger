/**
 * Owner sign-in - a completely separate path from user auth (04 s3).
 * The Worker rejects OWNER credentials at /api/auth/login and USER
 * credentials here, so the two surfaces can never be confused.
 */
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ownerLoginSchema, type OwnerLoginInput } from '../../../shared/validation';
import { ApiError, apiPost } from '../../lib/api';
import { useSession } from '../../hooks/use-session';
import { AuthLayout } from './AuthLayout';
import { AuthField, AuthNotice, AuthSubmit } from './AuthControls';

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OwnerLoginInput>({ resolver: zodResolver(ownerLoginSchema), mode: 'onBlur' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await apiPost('/api/owner/login', values);
      await refresh();
      navigate('/owner', { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        setFormError(
          e.status === 429
            ? 'Too many attempts. Please wait before trying again.'
            : e.message,
        );
      } else {
        setFormError('Could not sign in.');
      }
    }
  });

  return (
    <AuthLayout
      owner
      title="Owner sign-in"
      subtitle="Manage users, columns, system health and audit logs."
      footer={
        <Link to="/login">
          <ArrowLeft size={16} aria-hidden /> Back to user sign-in
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <AuthNotice>{formError}</AuthNotice>
        <AuthField
          id="owner-email"
          type="email"
          label="Owner email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="owner@example.com"
          error={errors.email}
          {...register('email')}
        />
        <AuthField
          id="owner-password"
          type="password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          error={errors.password}
          {...register('password')}
        />
        <AuthSubmit busy={isSubmitting} pending="Signing in…">Sign in as owner</AuthSubmit>
        <p className="auth-audit">
          <ShieldCheck size={16} aria-hidden /> All owner actions are recorded in the audit log.
        </p>
      </form>
    </AuthLayout>
  );
}
