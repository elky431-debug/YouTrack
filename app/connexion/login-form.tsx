'use client';

import { ArrowRight, Mail } from 'lucide-react';
import { useFormState } from 'react-dom';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { sendLoginLink, type LoginState } from './actions';

export function LoginForm({ suite }: { suite: string }) {
  const [state, action] = useFormState<LoginState, FormData>(sendLoginLink, { status: 'idle' });
  if (state.status === 'sent') {
    return (
      <div className="space-y-4">
        <Notice tone="success">
          {state.localLink ? (
            <>Mode local : pas d’e-mail envoyé. Utilise le lien ci-dessous pour te connecter avec {state.email}.</>
          ) : (
            <>
              Lien envoyé à <strong>{state.email}</strong>. Ouvre l’e-mail et clique sur le lien pour te connecter (pense à regarder dans les
              indésirables).
            </>
          )}
        </Notice>
        {state.localLink && (
          <a href={state.localLink} className="btn-primary w-full">
            Me connecter
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
          Adresse e-mail
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} placeholder="prenom@gmail.com" className="field" />
      </div>
      {state.status === 'error' && <Notice tone="error">{state.message}</Notice>}
      <SubmitButton pendingLabel="Envoi…" className="btn-primary w-full">
        <Mail className="h-4 w-4" aria-hidden="true" />
        Recevoir mon lien de connexion
      </SubmitButton>
    </form>
  );
}
