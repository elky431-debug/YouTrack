'use client';

import { Check, Copy, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import { generateScript, type ScriptState } from '@/app/app/produits/[id]/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import type { AiScript, AiScriptContent } from '@/lib/db/types';

export interface ScriptLabels {
  generate: string;
  generating: string;
  hook: string;
  beats: string;
  description: string;
  copy: string;
  copied: string;
  simulated: string;
  previous: string;
  review: string;
}

function asText(c: AiScriptContent, labels: ScriptLabels): string {
  return [`${labels.hook} : ${c.hook}`, '', `${labels.beats} :`, ...c.beats.map((b) => `${b.time} · ${b.text}`), '', `${labels.description} :`, c.description].join('\n');
}

export function ScriptCard({ script, labels }: { script: AiScript; labels: ScriptLabels }) {
  const [copied, setCopied] = useState(false);
  const c = script.content;
  return (
    <article className="rounded-xl border border-line bg-bg p-4">
      {c.simulated && <p className="mb-3 rounded-lg bg-surface px-3 py-2 text-xs text-muted">{labels.simulated}</p>}
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{labels.hook}</p>
      <p className="mt-1 font-semibold">{c.hook}</p>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">{labels.beats}</p>
      <ol className="mt-1 space-y-1.5 text-sm">
        {c.beats.map((b, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-16 shrink-0 tabular-nums text-muted">{b.time}</span>
            <span>{b.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">{labels.description}</p>
      <p className="mt-1 whitespace-pre-line rounded-lg bg-surface p-3 text-sm">{c.description}</p>
      <button
        type="button"
        className="btn-secondary btn-sm mt-3"
        onClick={() => {
          void navigator.clipboard?.writeText(asText(c, labels)).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {copied ? labels.copied : labels.copy}
      </button>
    </article>
  );
}

/** Bouton « Générer un script » et dernier script obtenu ; les précédents sont rendus par la page. */
export function ScriptGenerator({ productId, labels }: { productId: string; labels: ScriptLabels }) {
  const [state, action] = useFormState<ScriptState, FormData>(generateScript, { status: 'idle' });
  return (
    <div className="space-y-4">
      <form action={action}>
        <input type="hidden" name="productId" value={productId} />
        <SubmitButton pendingLabel={labels.generating} className="btn-primary">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {labels.generate}
        </SubmitButton>
      </form>
      {state.status === 'error' && state.message && <Notice tone="error">{state.message}</Notice>}
      {state.status === 'ok' && state.script && (
        <>
          <ScriptCard script={state.script} labels={labels} />
          <p className="text-xs text-muted">{labels.review}</p>
        </>
      )}
    </div>
  );
}
