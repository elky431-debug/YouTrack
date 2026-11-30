/**
 * Marchands du programme YouTube Shopping en France (Siècle Digital, octobre 2026) : Amazon, Cdiscount, Leroy Merlin,
 * SharkNinja. D'autres peuvent apparaître : ils gardent le nom donné par le scraper, sinon leur domaine.
 */
export const KNOWN_MERCHANTS = [
  { name: 'Amazon', domains: ['amazon.fr', 'amazon.com', 'amzn.to', 'amzn.eu', 'amazon.de', 'amazon.es', 'amazon.it'] },
  { name: 'Cdiscount', domains: ['cdiscount.com', 'cdiscount.fr'] },
  { name: 'Leroy Merlin', domains: ['leroymerlin.fr'] },
  { name: 'SharkNinja', domains: ['sharkninja.fr', 'ninjakitchen.fr', 'sharkclean.fr', 'sharkninja.com'] },
] as const;

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

/** Nom du marchand à partir de ce que donne le scraper (nom ou adresse). */
export function merchantName(raw: string | null | undefined, url?: string | null): string | null {
  const host = hostOf(url);
  if (host) {
    for (const m of KNOWN_MERCHANTS) if (m.domains.some((d) => host === d || host.endsWith(`.${d}`))) return m.name;
  }
  const text = (raw ?? '').trim();
  if (text) {
    const lower = text.toLowerCase().replace(/\s+/g, '');
    for (const m of KNOWN_MERCHANTS) {
      if (lower.includes(m.name.toLowerCase().replace(/\s+/g, ''))) return m.name;
      if (m.domains.some((d) => lower.includes(d))) return m.name;
    }
    return text.length > 40 ? text.slice(0, 40) : text;
  }
  if (host) return host;
  return null;
}

/**
 * Identifiant du produit chez le marchand, pour reconnaître le même produit tagué par plusieurs vidéos :
 * ASIN pour Amazon, identifiant de fiche pour Cdiscount et Leroy Merlin, sinon l'adresse sans paramètres de suivi.
 */
export function productKey(input: { merchant: string | null; url: string | null; externalId?: string | null; title: string }): string {
  const merchant = (input.merchant ?? 'inconnu').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (input.externalId) return `${merchant}:${input.externalId.trim().toLowerCase()}`;
  const url = input.url ?? '';
  const asin = url.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
  if (asin) return `amazon:${asin[1].toLowerCase()}`;
  const cdiscount = url.match(/cdiscount\.com\/.*\/f-[0-9]+-([a-z0-9]+)\.html/i);
  if (cdiscount) return `cdiscount:${cdiscount[1].toLowerCase()}`;
  const leroy = url.match(/leroymerlin\.fr\/produits\/.*?-(\d{6,})\.html/i);
  if (leroy) return `leroy-merlin:${leroy[1]}`;
  if (url) {
    try {
      const u = new URL(url);
      return `${merchant}:${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
    } catch {
      // adresse illisible : on retombe sur le titre
    }
  }
  return `${merchant}:titre:${input.title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 80)}`;
}

/** Paramètres de suivi retirés des liens produits (affiliation de YouTube, campagnes). */
const TRACKING_PARAMS = /^(utm_|tag$|ascsubtag$|linkcode$|linkid$|ref_?$|psc$|th$|clickref|awc$|gclid$|fbclid$|srsltid$)/i;

/**
 * Lien propre vers la fiche du marchand : Amazon ramené à amazon.fr/dp/ASIN, paramètres de suivi retirés ailleurs.
 * Les liens tagués portent le code d'affiliation de YouTube : on ne le renvoie pas tel quel aux abonnés.
 */
export function cleanProductUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const asin = url.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
  if (asin && host.startsWith('amazon.')) return `https://www.${host}/dp/${asin[1].toUpperCase()}`;
  for (const key of [...u.searchParams.keys()]) if (TRACKING_PARAMS.test(key)) u.searchParams.delete(key);
  u.hash = '';
  return u.toString();
}
