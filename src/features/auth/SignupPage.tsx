/**
 * Account creation. Capacity is bounded by MAX_USERS (a wrangler [vars]
 * value, never hard-coded); the Worker returns USER_LIMIT_REACHED when the
 * cap is hit and the UI explains it plainly.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { signupSchema, type SignupInput } from '../../../shared/validation';
import { ApiError, apiPost } from '../../lib/api';
import { useSession } from '../../hooks/use-session';
import { AuthLayout } from './AuthLayout';
import { AuthField, AuthNotice, AuthSubmit, PasswordHint } from './AuthControls';

export function SignupPage() {
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [formError, setFormError] = useState<string | null>(null);
  const [capacityFull, setCapacityFull] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema), mode: 'onBlur' });

  const pw = watch('password') ?? '';

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setCapacityFull(false);
    try {
      await apiPost('/api/auth/signup', values);
      await refresh();
      navigate('/ledger', { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'USER_LIMIT_REACHED') {
          setCapacityFull(true);
          return;
        }
        setFormError(e.message);
      } else {
        setFormError('Could not create the account. Please try again.');
      }
    }
  });

  if (capacityFull) {
    return (
      <AuthLayout
        title="Registration is closed"
        footer={<Link to="/login">Back to sign in</Link>}
      >
        <AuthNotice tone="warning">
          This ledger has reached its account limit. Ask the owner to free up a place or raise the limit.
        </AuthNotice>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up a private ledger for your transactions."
      footer={
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <AuthNotice>{formError}</AuthNotice>
        <AuthField
          id="displayName"
          type="text"
          label="Display name"
          autoComplete="name"
          placeholder="Your name"
          error={errors.displayName}
          {...register('displayName')}
        />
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
          autoComplete="new-password"
          placeholder="Create a password"
          error={errors.password}
          hint={<PasswordHint password={pw} />}
          {...register('password')}
        />
        <AuthSubmit busy={isSubmitting} pending="Creating account…">Create account</AuthSubmit>
      </form>
    </AuthLayout>
  );
}
