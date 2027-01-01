/**
 * Profile + appearance + session controls.
 * Forms use React Hook Form with the shared Zod schema and inline,
 * field-level errors (16 s8) - never a generic banner for validation.
 */
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileUpdateSchema, type ProfileUpdateInput } from '../../../shared/validation';
import type { Profile, UserSettings } from '../../../shared/types';
import { Check, LogOut, Monitor } from 'lucide-react';
import { AvatarChip, IconChip } from '../../components/ui/shell-primitives';
import { LoadingRows, QueryNotice } from '../../components/ui/query-states';
import {
  Button,
  Card,
  FieldError,
  Hint,
  Input,
  Label,
  SectionTitle,
  Textarea,
} from '../../components/ui/primitives';
import { useToast } from '../../components/ui/overlays';
import { useSession } from '../../hooks/use-session';
import { ApiError, apiGet, apiPatch } from '../../lib/api';
import { THEMES } from '../../lib/theme';
import { formatDateMedium } from '../../lib/format';

export function ProfileTab() {
  const { user, signOut, theme, setTheme } = useSession();
  const { toast } = useToast();
  const qc = useQueryClient();

  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiGet<{ profile: Profile; settings: UserSettings }>('/api/profile'),
  });

  const { data, isLoading } = profile;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileUpdateInput>({ resolver: zodResolver(profileUpdateSchema) });

  useEffect(() => {
    if (data?.profile) {
      reset({
        displayName: data.profile.displayName,
        fullName: data.profile.fullName ?? '',
        bio: data.profile.bio ?? '',
      });
    }
  }, [data, reset]);

  const update = useMutation({
    mutationFn: (values: ProfileUpdateInput) => apiPatch('/api/profile', values),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      toast({ title: 'Profile saved', tone: 'success' });
    },
    onError: (e) =>
      toast({
        title: 'Could not save profile',
        description: e instanceof ApiError ? e.message : undefined,
        tone: 'danger',
      }),
  });

  const name = data?.profile.displayName || user?.displayName;
  return (
    <div className="account-profile">
      <Card padded={false} className="account-identity">
        <div className="account-person">
          <AvatarChip name={name} size={60} className="self-avatar" />
          <div className="min-w-0">
            <h2 className="text-[21px]">{name}</h2>
            <p className="mt-1 text-[13px] text-content-2">{user?.email}</p>
            {user && (
              <p className="mt-1 text-xs text-content-3">
                Member since {formatDateMedium(new Date(user.createdAt).toISOString().slice(0, 10))}
                {user.authProvider === 'GOOGLE' && ' · Google account'}
              </p>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <QueryNotice query={profile} resource="your profile" />
          {isLoading && <LoadingRows count={3} />}
          {data && (
            <form onSubmit={handleSubmit((v) => update.mutate(v))} noValidate className="space-y-5">
              <div>
                <Label htmlFor="displayName" required>Display name</Label>
                <Input
                  id="displayName" autoComplete="nickname" required
                  invalid={Boolean(errors.displayName)} aria-describedby="display-feedback"
                  {...register('displayName')}
                />
                <div id="display-feedback">
                  <FieldError>{errors.displayName?.message}</FieldError>
                  <Hint>Appears on your PDF exports.</Hint>
                </div>
              </div>
              <div>
                <Label htmlFor="fullName">Full name</Label>
                <Input
                  id="fullName" autoComplete="name"
                  invalid={Boolean(errors.fullName)} aria-describedby="full-name-feedback"
                  {...register('fullName')}
                />
                <div id="full-name-feedback"><FieldError>{errors.fullName?.message}</FieldError></div>
              </div>
              <div>
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio" rows={3} className="block resize-y"
                  aria-invalid={Boolean(errors.bio)} aria-describedby="bio-feedback"
                  {...register('bio')}
                />
                <div id="bio-feedback"><FieldError>{errors.bio?.message}</FieldError></div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
                {update.isPaused && (
                  <span role="status" className="text-[13px] text-warning">Waiting to reconnect</span>
                )}
                <Button type="submit" variant="primary" loading={update.isPending} disabled={!isDirty}>
                  Save changes
                </Button>
              </div>
            </form>
          )}
        </div>
      </Card>

      <div className="space-y-4 min-w-0">
        <Card className="sm:p-6">
          <SectionTitle title="Appearance" subtitle="Choose a theme or a tint for your workspace." />
          <div className="account-choices" role="group" aria-label="Theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                aria-pressed={theme === t.id}
                className="account-choice"
              >
                {t.group === 'Appearance' ? (
                  <span className="account-preview" aria-hidden data-theme={t.id}>
                    <span className="account-preview-nav" />
                    <span className="account-preview-summary" />
                    <span className="account-preview-rows" />
                  </span>
                ) : (
                  <span className="account-tint" aria-hidden style={{ background: t.bg, color: t.swatch }} />
                )}
                <span className="flex-1">{t.label}</span>
                {theme === t.id && <Check aria-hidden size={16} />}
              </button>
            ))}
          </div>
        </Card>
        <Card className="account-session">
          <IconChip tone="neutral"><Monitor size={19} /></IconChip>
          <div>
            <h2>This device</h2>
            <p className="mt-1.5 text-[13px] text-content-3">
              Unsynced changes stay on this device until you sign in here again.
            </p>
          </div>
          <Button type="button" onClick={() => void signOut()}>
            <LogOut aria-hidden size={16} />
            Sign out
          </Button>
        </Card>
      </div>
    </div>
  );
}
