import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { resetPasswordSchema, type ResetPasswordInput } from '../../../shared/validation';
import { ApiError, apiPost } from '../../lib/api';
import { Button } from '../../components/ui/primitives';
import { AuthLayout } from './AuthLayout';
import { AuthField, AuthNotice, AuthSubmit, PasswordHint } from './AuthControls';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onBlur',
  });

  const pw = watch('password') ?? '';

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await apiPost('/api/auth/reset-password', {
        email: values.email,
        password: values.password,
      });
      setSuccess(true);
    } catch (e) {
      if (e instanceof ApiError) {
        setFormError(e.message || 'Could not reset password. Please check your email and try again.');
      } else {
        setFormError('Could not reset password. Please check your connection and try again.');
      }
    }
  });

  if (success) {
    const email = getValues('email');
    return (
      <AuthLayout
        title="Password updated"
        footer={<Link to="/login">Return to sign in</Link>}
      >
        <AuthNotice tone="success">You can now sign in with your new password.</AuthNotice>
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/login', { state: { email } })}
        >
          Sign in now
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Choose a new password for your account."
      footer={
        <p>
          Remember your password? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <AuthNotice>{formError}</AuthNotice>
        <AuthField
          id="email"
          type="email"
          label="Account email"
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
          label="New password"
          autoComplete="new-password"
          placeholder="Create a password"
          hint={<PasswordHint password={pw} />}
          error={errors.password}
          {...register('password')}
        />
        <AuthField
          id="confirmPassword"
          type="password"
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Repeat password"
          error={errors.confirmPassword}
          {...register('confirmPassword')}
        />
        <AuthSubmit busy={isSubmitting} pending="Updating password…">Update password</AuthSubmit>
      </form>
    </AuthLayout>
  );
}
