/**
 * Renonciation au droit de rétractation (articles L221-25 et L221-28 du Code de la consommation) : case obligatoire,
 * jamais cochée d'avance, avant toute ouverture du paiement. Le texte exact est enregistré avec la date
 * (`user_consents`) et recopié dans les métadonnées du paiement Whop.
 */
export const WAIVER_KIND = 'renonciation_retractation';
export const WAIVER_TEXT = 'Je demande l’accès immédiat au service et je renonce expressément à mon droit de rétractation.';
export const WAIVER_FIELD = 'renonciation';
export const WAIVER_VALUE = 'oui';

export function hasWaiver(formData: FormData): boolean {
  return formData.get(WAIVER_FIELD) === WAIVER_VALUE;
}
