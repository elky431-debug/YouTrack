import { Bookmark, BookmarkCheck } from 'lucide-react';
import { toggleSavedProduct } from '@/app/app/actions';
import { SubmitButton } from '@/components/ui/submit-button';

/** Bouton « Enregistrer » d'un produit (formulaire serveur : marche sans JavaScript). */
export function SaveButton({ productId, saved, compact = false }: { productId: string; saved: boolean; compact?: boolean }) {
  const label = saved ? 'Enregistré' : 'Enregistrer';
  return (
    <form action={toggleSavedProduct}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="save" value={saved ? '0' : '1'} />
      <SubmitButton className={`${saved ? 'btn-secondary text-accent-ink' : 'btn-secondary'} ${compact ? 'btn-sm px-2.5' : ''}`}>
        {saved ? <BookmarkCheck className="h-4 w-4" aria-hidden="true" /> : <Bookmark className="h-4 w-4" aria-hidden="true" />}
        <span className={compact ? 'sr-only' : ''}>{label}</span>
      </SubmitButton>
    </form>
  );
}
