// @ts-check
/**
 * Domaines d'images autorisés (next.config.mjs → images.remotePatterns, et composants d'image). Domaines vus dans les
 * données réelles ou la documentation des fournisseurs :
 *  - Apify (s-r/youtube-shopping-scraper, export du 29 novembre 2026) : photos produits sur encrypted-tbn0…3.gstatic.com
 *    (vignettes Google Shopping), avatars de chaînes sur yt3.ggpht.com ;
 *  - YouTube : miniatures sur i.ytimg.com (et i1…i9.ytimg.com), avatars sur yt3.ggpht.com / yt3.googleusercontent.com ;
 *  - Amazon (Nexscope amazon-market-product-detail) : m.media-amazon.com, images-eu / images-na.ssl-images-amazon.com ;
 *    Nexscope sert aussi des fichiers depuis agent-files.linkfox.com (constaté par Tracktout) ;
 *  - marchands du programme en France : sharkninja.fr, cdscdn.com (Cdiscount), media.adeo.com (Leroy Merlin).
 * Jamais de joker global. Un domaine réel absent d'ici : l'ajouter dans IMAGE_HOSTS (séparés par des virgules,
 * « *. » accepté en tête), puis redéployer. Une image d'un domaine inconnu s'affiche quand même, sans optimisation.
 */
export const DEFAULT_IMAGE_HOSTS = [
  'm.media-amazon.com',
  '*.media-amazon.com',
  'images-eu.ssl-images-amazon.com',
  'images-na.ssl-images-amazon.com',
  '*.ytimg.com',
  'i.ytimg.com',
  '*.ggpht.com',
  'yt3.googleusercontent.com',
  '*.gstatic.com',
  'sharkninja.fr',
  '*.sharkninja.fr',
  '*.cdscdn.com',
  'media.adeo.com',
  'agent-files.linkfox.com',
];

/** @returns {string[]} */
export function imageHostPatterns() {
  const extra = (typeof process !== 'undefined' ? (process.env.IMAGE_HOSTS ?? '') : '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^(\*\.)?[a-z0-9.-]+\.[a-z]{2,}$/.test(h));
  return [...new Set([...DEFAULT_IMAGE_HOSTS, ...extra])];
}

/**
 * @param {string} host
 * @param {string[]} [patterns]
 */
export function isAllowedImageHost(host, patterns = DEFAULT_IMAGE_HOSTS) {
  const h = host.toLowerCase();
  return patterns.some((p) => (p.startsWith('*.') ? h.endsWith(p.slice(1)) && h.length > p.length - 1 : h === p));
}

/** Format attendu par next.config (`**.domaine` couvre tous les sous-domaines). */
export function remotePatterns() {
  return imageHostPatterns().map((p) => ({ protocol: /** @type {'https'} */ ('https'), hostname: p.startsWith('*.') ? `**.${p.slice(2)}` : p }));
}
