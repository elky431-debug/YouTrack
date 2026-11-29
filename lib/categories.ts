/**
 * Catégories des produits. Les scrapers YouTube Shopping ne donnent pas toujours de catégorie : Tagtout la déduit du
 * titre (mots-clés), et du marchand en dernier recours. Une catégorie fournie par le scraper l'emporte si elle est connue.
 */
export const CATEGORIES = [
  'Cuisine',
  'Maison',
  'Bricolage',
  'Jardin',
  'Beauté',
  'Santé',
  'High-tech',
  'Mode',
  'Sport',
  'Enfants',
  'Animaux',
  'Auto',
  'Autre',
] as const;
export type Category = (typeof CATEGORIES)[number];

const RULES: Array<[Category, RegExp]> = [
  ['Cuisine', /\b(friteuse|air ?fryer|blender|mixeur|robot (?:cuiseur|patissier|patissier)|cocotte|poele|casserole|couteau|cafeti[ee]re|machine a cafe|expresso|bouilloire|grille-pain|gaufrier|cuisine|ninja|thermomix|extracteur de jus|presse-agrumes|plancha|barbecue|mandoline|ustensile|vaisselle|lunch ?box|gourde|mug|refrigerateur|frigo|organiseur de cuisine)\b/i],
  ['Bricolage', /\b(perceuse|visseuse|scie|ponceuse|meuleuse|outil|tournevis|niveau laser|etabli|cloueur|perforateur|decapeur|cle a choc|bricolage|peinture|ruban adhesif|serre-joint)\b/i],
  ['Jardin', /\b(jardin|tondeuse(?! (?:a )?barbe)|taille-haie|souffleur|arrosage|tuyau d'arrosage|plante|potager|piscine|salon de jardin|parasol|debroussailleuse|secateur|terrasse|solaire exterieur)\b/i],
  ['Beauté', /\b(seche-cheveux|lisseur|boucleur|airwrap|maquillage|mascara|rouge a levres|serum|creme|parfum|soin du visage|epilateur|brosse soufflante|vernis|skincare|shampoing|shampooing|rasoir|tondeuse (?:a )?barbe)\b/i],
  ['Santé', /\b(masseur|massage|pistolet de massage|tensiometre|thermometre|complement|vitamine|brosse a dents|hydropulseur|balance connectee|oreiller ergonomique|posture)\b/i],
  ['High-tech', /\b(ecouteurs|casque|enceinte|chargeur|cable|smartphone|telephone|tablette|ordinateur|pc portable|clavier|souris|webcam|micro(?:phone)?|camera|gopro|drone|montre connectee|smartwatch|tv|television|projecteur|console|manette|ssd|disque dur|powerbank|batterie externe|ring light|trepied|stabilisateur|airpods|iphone|samsung|xiaomi|ipad|apple pencil|stylet|airtags?|traqueur|tracker|traceur|localisateur|bluetooth|usb-?c)\b/i],
  ['Maison', /\b(aspirateur|nettoyeur|serpilliere|balai|purificateur|deshumidificateur|ventilateur|radiateur|chauffage|lampe|luminaire|ampoule|rangement|etagere|coussin|couette|drap|matelas|rideau|tapis|decoration|bougie|diffuseur|fer a repasser|defroisseur|robot aspirateur|shark|dyson|lessive|cintres?|oreiller|taie|accroche tableau|crochets? (?:adhesifs?|autocollants?|muraux|mural)|patere|penderie)\b/i],
  ['Mode', /\b(t-shirt|tee-shirt|sweat|pull|veste|manteau|jean|pantalon|robe|chaussures|baskets|sneakers|sac|montre(?! connectee)|bijou|collier|bracelet|lunettes|casquette|chaussettes|lingerie|maillot)\b/i],
  ['Sport', /\b(haltere|kettlebell|tapis de yoga|yoga|fitness|musculation|velo|trottinette|running|course a pied|elastique|banc de musculation|corde a sauter|proteine|randonnee|camping|tente)\b/i],
  ['Enfants', /\b(jouet|lego|poupee|peluche|bebe|poussette|siege auto|couche|jeu de societe|jeu de construction|puzzle|enfant|playmobil|biberon|babyphone)\b/i],
  ['Animaux', /\b(chien|chat|croquettes|litiere|arbre a chat|laisse|collier pour|aquarium|animal|animaux|gamelle)\b/i],
  ['Auto', /\b(voiture|auto(?:mobile)?|pneu|dashcam|camera de recul|compresseur|aspirateur voiture|moto|casque moto|gps|porte-velo|booster batterie)\b/i],
];

const MERCHANT_DEFAULT: Record<string, Category> = {
  'Leroy Merlin': 'Bricolage',
  SharkNinja: 'Maison',
};

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

/** Minuscules sans accents : les règles sont écrites sans accents (\b ne reconnaît pas « é » comme une lettre). */
function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'");
}

export function categorize(title: string, options: { given?: string | null; merchant?: string | null } = {}): Category {
  if (isCategory(options.given)) return options.given;
  const text = plain(title);
  for (const [category, rule] of RULES) if (rule.test(text)) return category;
  const given = plain(options.given ?? '');
  if (given) for (const [category, rule] of RULES) if (rule.test(given)) return category;
  if (options.merchant && MERCHANT_DEFAULT[options.merchant]) return MERCHANT_DEFAULT[options.merchant];
  return 'Autre';
}

/** Rayons d'Amazon.fr → catégories Tagtout (premier mot du rayon, sans accents). */
const MARKETPLACE_CATEGORIES: Array<[RegExp, Category]> = [
  [/^(cuisine|gros electromenager|luminaires|eclairage)/, 'Maison'],
  [/^(high-tech|informatique|jeux video|photo|telephone)/, 'High-tech'],
  [/^(beaute|luxe beaute)/, 'Beauté'],
  [/^(hygiene|sante)/, 'Santé'],
  [/^(bricolage|outils)/, 'Bricolage'],
  [/^jardin/, 'Jardin'],
  [/^sports?/, 'Sport'],
  [/^(jeux et jouets|jouets|bebe|puericulture)/, 'Enfants'],
  [/^(animalerie|animaux)/, 'Animaux'],
  [/^(auto|moto)/, 'Auto'],
  [/^(vetements|mode|chaussures|bagages|bijoux|montres)/, 'Mode'],
  [/^(epicerie|livres|fournitures|instruments|musique)/, 'Autre'],
];

/** Catégorie Tagtout d'un rayon de marchand (« Cuisine et Maison » → Maison), ou null si on ne sait pas. */
export function categoryFromMarketplace(name: string | null | undefined): Category | null {
  if (!name) return null;
  const text = plain(name);
  for (const [rule, category] of MARKETPLACE_CATEGORIES) if (rule.test(text)) return category;
  const guess = categorize(name);
  return guess === 'Autre' ? null : guess;
}
