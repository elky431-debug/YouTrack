'use client';

import { KeyRound, LogIn, Mail, UserPlus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useFormState } from 'react-dom';
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthFormState } from '@/app/connexion/actions';
import { ButtonArrow } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

const idle: AuthFormState = { status: 'idle' };

function EmailField({ label, placeholder, defaultValue }: { label: string; placeholder: string; defaultValue?: string }) {
  return (
    <div>
      <label htmlFor="email" className="label">
        {label}
      </label>
      <input id="email" name="email" type="email" autoComplete="email" required defaultValue={defaultValue} placeholder={placeholder} className="field" />
    </div>
  );
}

function PasswordField({ id, label, hint, autoComplete }: { id: 'password' | 'confirm'; label: string; hint?: string; autoComplete: 'current-password' | 'new-password' }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type="password"
        autoComplete={autoComplete}
        required
        minLength={autoComplete === 'new-password' ? 8 : undefined}
        aria-describedby={hint ? `${id}-aide` : undefined}
        className="field"
      />
      {hint && (
        <p id={`${id}-aide`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

function ErrorNotice({ state }: { state: AuthFormState }) {
  return state.status === 'error' && state.message ? <Notice tone="error">{state.message}</Notice> : null;
}

export function SignInForm({
  suite,
  labels,
}: {
  suite: string;
  labels: { email: string; placeholder: string; password: string; submit: string; submitting: string };
}) {
  const [state, action] = useFormState<AuthFormState, FormData>(signIn, idle);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="suite" value={suite} />
      <EmailField label={labels.email} placeholder={labels.placeholder} defaultValue={state.email} />
      <PasswordField id="password" label={labels.password} autoComplete="current-password" />
      <ErrorNotice state={state} />
      <SubmitButton pendingLabel={labels.submitting} className="btn-primary w-full">
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {labels.submit}
      </SubmitButton>
    </form>
  );
}

export function SignUpForm({
  labels,
}: {
  labels: { email: string; placeholder: string; password: string; passwordHint: string; confirm: string; submit: string; submitting: string };
}) {
  const [state, action] = useFormState<AuthFormState, FormData>(signUp, idle);
  return (
    <form action={action} className="space-y-4" noValidate>
      <EmailField label={labels.email} placeholder={labels.placeholder} defaultValue={state.email} />
      <PasswordField id="password" label={labels.password} hint={labels.passwordHint} autoComplete="new-password" />
      <PasswordField id="confirm" label={labels.confirm} autoComplete="new-password" />
      <ErrorNotice state={state} />
      <SubmitButton pendingLabel={labels.submitting} className="btn-primary w-full">
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {labels.submit}
      </SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm({
  labels,
}: {
  labels: { email: string; placeholder: string; submit: string; submitting: string; sent: string; local: string; open: string };
}) {
  const [state, action] = useFormState<AuthFormState, FormData>(requestPasswordReset, idle);
  if (state.status === 'sent') {
    return (
      <div className="space-y-4">
        <Notice tone="success">{state.localLink ? labels.local : labels.sent}</Notice>
        {state.localLink && (
          <a href={state.localLink} className="group/btn btn-primary w-full">
            {labels.open}
            <ButtonArrow />
          </a>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <EmailField label={labels.email} placeholder={labels.placeholder} defaultValue={state.email} />
      <ErrorNotice state={state} />
      <SubmitButton pendingLabel={labels.submitting} className="btn-primary w-full">
        <Mail className="h-4 w-4" aria-hidden="true" />
        {labels.submit}
      </SubmitButton>
    </form>
  );
}

/** Nouveau mot de passe : après le lien de réinitialisation (`suite` = page suivante) ou depuis la page Compte. */
export function NewPasswordForm({
  suite,
  labels,
  className = 'btn-primary w-full',
}: {
  suite?: string;
  labels: { password: string; passwordHint: string; confirm: string; submit: string; submitting: string };
  className?: string;
}) {
  const [state, action] = useFormState<AuthFormState, FormData>(updatePassword, idle);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === 'ok') ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4" noValidate>
      {suite && <input type="hidden" name="suite" value={suite} />}
      <PasswordField id="password" label={labels.password} hint={labels.passwordHint} autoComplete="new-password" />
      <PasswordField id="confirm" label={labels.confirm} autoComplete="new-password" />
      <ErrorNotice state={state} />
      {state.status === 'ok' && state.message && <Notice tone="success">{state.message}</Notice>}
      <SubmitButton pendingLabel={labels.submitting} className={className}>
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        {labels.submit}
      </SubmitButton>
    </form>
  );
}
