'use client';

import { FileUp, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useFormState } from 'react-dom';
import { addEarning, importEarnings, type EarningFormState } from '@/app/app/gains/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

const MERCHANTS = ['Amazon', 'Cdiscount', 'Leroy Merlin', 'SharkNinja'];

function Result({ state }: { state: EarningFormState }) {
  if (state.status === 'idle') return null;
  return (
    <div className="space-y-2">
      <Notice tone={state.status === 'ok' ? 'success' : 'error'}>{state.message}</Notice>
      {state.errors && state.errors.length > 0 && (
        <ul className="list-inside list-disc text-xs text-muted">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AddEarningForm({ today, products }: { today: string; products: string[] }) {
  const [state, action] = useFormState<EarningFormState, FormData>(addEarning, { status: 'idle' });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === 'ok') ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="day" className="label">
            Date
          </label>
          <input id="day" name="day" type="date" required defaultValue={today} max={today} className="field" />
        </div>
        <div>
          <label htmlFor="merchant" className="label">
            Marchand
          </label>
          <select id="merchant" name="merchant" className="field" defaultValue="">
            <option value="">Non précisé</option>
            {MERCHANTS.map((m) => (
              <option key={m}>{m}</option>
            ))}
            <option value="Autre">Autre</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="product" className="label">
          Produit
        </label>
        <input id="product" name="product" required list="produits-connus" placeholder="Nom du produit" className="field" autoComplete="off" />
        <datalist id="produits-connus">
          {products.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      <div>
        <label htmlFor="video" className="label">
          Vidéo (lien ou titre, facultatif)
        </label>
        <input id="video" name="video" placeholder="https://www.youtube.com/shorts/…" className="field" autoComplete="off" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label htmlFor="commission" className="label">
            Commission (€)
          </label>
          <input id="commission" name="commission" inputMode="decimal" required placeholder="4,20" className="field" />
        </div>
        <div>
          <label htmlFor="sales" className="label">
            Ventes (€)
          </label>
          <input id="sales" name="sales" inputMode="decimal" placeholder="139,98" className="field" />
        </div>
        <div>
          <label htmlFor="quantity" className="label">
            Quantité
          </label>
          <input id="quantity" name="quantity" inputMode="numeric" placeholder="2" className="field" />
        </div>
      </div>
      <Result state={state} />
      <SubmitButton pendingLabel="Ajout…" className="btn-primary w-full sm:w-auto">
        <Plus className="h-4 w-4" aria-hidden="true" />
        Ajouter la commission
      </SubmitButton>
    </form>
  );
}

export function ImportEarningsForm({ templateHref }: { templateHref: string }) {
  const [state, action] = useFormState<EarningFormState, FormData>(importEarnings, { status: 'idle' });
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="file" className="label">
          Fichier CSV
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain" required className="field py-2.5 file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-1 file:text-sm file:font-medium" />
      </div>
      <p className="text-xs text-muted">
        Colonnes reconnues par leur nom : <strong>date</strong>, <strong>produit</strong>, <strong>commission</strong> (obligatoires), vidéo, marchand, ventes, quantité.
        Séparateur virgule ou point-virgule, montants « 4,20 » ou « 4.20 », dates « 12/11/2026 » ou « 2026-11-12 ».{' '}
        <a href={templateHref} download="modele-gains-tagtout.csv" className="font-medium text-accent-ink underline">
          Télécharger un modèle
        </a>
      </p>
      <Result state={state} />
      <SubmitButton pendingLabel="Import…" className="btn-secondary w-full sm:w-auto">
        <FileUp className="h-4 w-4" aria-hidden="true" />
        Importer le fichier
      </SubmitButton>
    </form>
  );
}
