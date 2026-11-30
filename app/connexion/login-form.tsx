'use client';

import { Mail } from 'lucide-react';
import { useFormState } from 'react-dom';
import { ButtonArrow } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { sendLoginLink, type LoginState } from './actions';

export function LoginForm({ suite, labels }: { suite: string; labels: { email: string; placeholder: string; send: string; sending: string; sent: string; sentTo: string; connect: string } }) {
  const [state, action] = useFormState<LoginState, FormData>(sendLoginLink, { status: 'idle' });
  if (state.status === 'sent') {
    return (
      <div className="space-y-4">
        <Notice tone="success">
          {state.localMessage ?? (
            <>
              {labels.sent} <span className="mt-1 block text-xs text-muted">{labels.sentTo} : <strong className="text-fg">{state.email}</strong></span>
            </>
          )}
        </Notice>
        {state.localLink && (
          <a href={state.localLink} className="group/btn btn-primary w-full">
            {labels.connect}
            <ButtonArrow />
          </a>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="suite" value={suite} />
      <div>
        <label htmlFor="email" className="label">
          {labels.email}
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} placeholder={labels.placeholder} className="field" />
      </div>
      {state.status === 'error' && <Notice tone="error">{state.message}</Notice>}
      <SubmitButton pendingLabel={labels.sending} className="btn-primary w-full">
        <Mail className="h-4 w-4" aria-hidden="true" />
        {labels.send}
      </SubmitButton>
    </form>
  );
}
