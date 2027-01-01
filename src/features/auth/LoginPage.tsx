/**
 * User sign-in (04 section 2). Uses the SHARED Zod schema so the client and
 * Worker validate identically - no drift between the two.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { loginSchema, type LoginInput } from '../../../shared/validation';
import type { SessionUser } from '../../../shared/types';
import { ApiError, apiPost } from '../../lib/api';
import { Button } from '../../components/ui/primitives';
import { useSession } from '../../hooks/use-session';
import { AuthLayout } from './AuthLayout';
import { AuthField, AuthNotice, AuthSubmit } from './AuthControls';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const stateEmail = (location.state as { email?: string } | null)?.email;
  const { refresh, setUser } = useSession();
  const [formError, setFormError] = useState<string | null>(null);

  const oauthError = searchParams.get('error');
  const getErrorMessage = () => {
    if (formError) return formError;
    if (oauthError === 'google_not_configured') {
      return 'Google sign-in is not yet configured for this deployment. Please sign in with your email & password, or contact your administrator.';
    }
    if (oauthError === 'oauth_state') {
      return 'Google sign-in session expired. Please try again.';
    }
    if (oauthError === 'oauth_exchange' || oauthError === 'oauth_token' || oauthError === 'oauth_verify') {
      return 'Google authentication could not be completed. Please try again or sign in with password.';
    }
    if (oauthError === 'oauth_unverified') {
      return 'Your Google email is not verified.';
    }
    if (oauthError === 'account_disabled') {
      return 'This account has been deactivated.';
    }
    if (oauthError === 'use_owner_login') {
      return 'Owner accounts must sign in via the Owner sign-in link below.';
    }
    if (oauthError) {
      return 'Sign-in failed. Please try again.';
    }
    return null;
  };
  const activeError = getErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    defaultValues: { email: stateEmail ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await apiPost<{ user: SessionUser }>('/api/auth/login', values);
      if (res?.user) {
        setUser(res.user);
      }
      await refresh();
      navigate('/ledger', { replace: true });
    } catch (e) {
      // Generic message by design: never reveal whether the email exists
      // (20-security.txt, user enumeration).
      if (e instanceof ApiError) {
        setFormError(
          e.status === 429
            ? 'Too many attempts. Please wait a moment and try again.'
            : e.status === 0
              ? 'You appear to be offline. Sign-in needs a connection.'
              : e.message,
        );
      } else {
        setFormError('Could not sign in. Please try again.');
      }
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your private ledger."
      showReset
      footer={
        <p>
          Need an account? <Link to="/signup">Request access</Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <AuthNotice>{activeError}</AuthNotice>
        <AuthField
          id="email"
          type="email"
          label="Email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="you@example.com"
          error={errors.email}
          {...register('email')}
        />
        <AuthField
          id="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          action={<Link to="/forgot-password">Forgot password?</Link>}
          error={errors.password}
          {...register('password')}
        />
        <AuthSubmit busy={isSubmitting} pending="Signing in…">Sign in</AuthSubmit>
        <div className="auth-divider">or</div>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={isSubmitting}
          onClick={() => {
            window.location.href = '/api/auth/google/start';
          }}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden>
            <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.5 5.5 0 01-2.4 3.6v3h3.87c2.27-2.09 3.57-5.17 3.57-8.63z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.28v3.09A12 12 0 0012 24z" />
            <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 010-4.58V6.62H1.28a12 12 0 000 10.76l3.99-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 001.28 6.62l3.99 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
          </svg>
          Continue with Google
        </Button>
      </form>
    </AuthLayout>
  );
}
