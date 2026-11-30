/**
 * Nom du produit. Change-le ici, il change partout (le domaine n'est pas encore choisi : voir RAPPORT.md).
 */
export const BRAND = 'Tagtout';

/** Promesse, reprise du cahier des charges. */
export const BRAND_TAGLINE = 'Vois ce que tes concurrents taguent sur YouTube et ce qui leur rapporte des vues';

/** Description courte (référencement, partage) : ce que fait le produit, sans promesse de gains. */
export const BRAND_DESCRIPTION =
  'Tagtout te montre ce que tes concurrents taguent sur YouTube Shopping et les vues que ça leur rapporte : chaînes de ta niche, espion de chaînes, produits les plus tagués et suivi de tes commissions. En français, pour les affiliés YouTube.';

/** Identifiant technique (cookies, clés de stockage) dérivé du nom, sans accents. */
export const BRAND_SLUG = BRAND.normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-');

/** Nom en deux tons dans le logo : « Tag » à l'encre, « tout » en rouge. */
export const BRAND_SPLIT: [string, string] = [BRAND.slice(0, 3), BRAND.slice(3)];

/** Produit frère, pour le pack (prix et lien à confirmer : RAPPORT.md). */
export const SISTER_BRAND = 'Tracktout';
