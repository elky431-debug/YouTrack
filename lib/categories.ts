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

/** Mêmes catégories pour les titres en anglais (produits américains), essayées après les règles françaises. */
const RULES_EN: Array<[Category, RegExp]> = [
  // Animaux d'abord : « Dog Chew Toys » est un produit pour chien, pas un jouet d'enfant.
  ['Animaux', /\b(dog|cat|puppy|kitten|pet|litter|leash|aquarium|bird feeder)\b/i],
  ['Cuisine', /\b(kitchen|cookware|knife set|knives|skillet|frying pan|saucepan|dutch oven|coffee maker|espresso|kettle|toaster|waffle maker|juicer|food processor|stand mixer|instant pot|pressure cooker|slow cooker|rice cooker|griddle|grill pan|cutting board|measuring cups|water bottle|tumbler|stanley cup|fridge|refrigerator|lunch box)\b/i],
  ['Bricolage', /\b(drill|impact driver|saw|sander|grinder|screwdriver|wrench|tool set|toolbox|tool kit|laser level|workbench|nail gun|heat gun|tape measure|clamp|dewalt|milwaukee|ryobi)\b/i],
  ['Jardin', /\b(garden|lawn mower|hedge trimmer|leaf blower|garden hose|sprinkler|planter|raised bed|patio|outdoor furniture|pool|string trimmer|pruning shears|solar lights?)\b/i],
  ['Beauté', /\b(hair dryer|straightener|curling iron|curler|airwrap|makeup|mascara|lipstick|lip gloss|serum|moisturi[sz]er|cream|perfume|fragrance|skincare|skin care|shampoo|conditioner|razor|nail polish|beard trimmer|epilator|sunscreen)\b/i],
  ['Santé', /\b(massager|massage gun|blood pressure|thermometer|supplements?|vitamins?|toothbrush|water flosser|smart scale|ergonomic pillow|posture corrector|first aid)\b/i],
  ['High-tech', /\b(earbuds|headphones|speaker|charger|cable|smartphone|phone|tablet|laptop|keyboard|mouse|webcam|microphone|camera|drone|smartwatch|smart watch|tv|television|projector|console|controller|ssd|hard drive|power bank|ring light|tripod|gimbal|airpods|iphone|ipad|kindle|echo dot|alexa|airtags?|tracker|bluetooth|usb-?c|monitor|router)\b/i],
  ['Maison', /\b(vacuum|robot vacuum|mop|air purifier|dehumidifier|humidifier|fan|heater|lamp|light bulbs?|storage|organizer|shelf|shelves|pillow|comforter|duvet|sheets|mattress|curtains?|rug|decor|candle|diffuser|steamer|iron|laundry|hangers?|towels?|shower|bathroom|closet)\b/i],
  ['Mode', /\b(t-shirt|shirt|hoodie|sweater|sweatshirt|jacket|coat|jeans|pants|leggings|dress|shoes|sneakers|boots|sandals|bag|backpack|purse|handbag|watch|jewelry|necklace|bracelet|earrings|sunglasses|hat|cap|socks|swimsuit|bikini)\b/i],
  ['Sport', /\b(dumbbells?|kettlebell|yoga mat|yoga|fitness|workout|gym|treadmill|exercise bike|bike|bicycle|scooter|running|resistance bands?|jump rope|protein|hiking|camping|tent|golf)\b/i],
  ['Enfants', /\b(toys?|lego|doll|plush|baby|stroller|car seat|diapers?|board game|puzzle|kids|toddler|baby monitor|bottle warmer)\b/i],
  ['Auto', /\b(car|truck|tires?|dash ?cam|backup camera|tire inflator|jump starter|motorcycle|car vacuum|car mount|windshield)\b/i],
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
  for (const [category, rule] of RULES_EN) if (rule.test(text)) return category;
  const given = plain(options.given ?? '');
  if (given) for (const [category, rule] of [...RULES, ...RULES_EN]) if (rule.test(given)) return category;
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
  // Rayons d'Amazon.com.
  [/^(kitchen|appliances)/, 'Cuisine'],
  [/^(home|furniture|lighting|household)/, 'Maison'],
  [/^(electronics|computers|cell phones|video games|camera)/, 'High-tech'],
  [/^(beauty|luxury beauty)/, 'Beauté'],
  [/^(health)/, 'Santé'],
  [/^(tools|home improvement|industrial)/, 'Bricolage'],
  [/^(patio|lawn|garden)/, 'Jardin'],
  [/^(sports|outdoors)/, 'Sport'],
  [/^(toys|baby)/, 'Enfants'],
  [/^(pet)/, 'Animaux'],
  [/^(automotive)/, 'Auto'],
  [/^(clothing|fashion|shoes|jewelry|luggage)/, 'Mode'],
  [/^(grocery|books|office|musical)/, 'Autre'],
];

/** Catégorie Tagtout d'un rayon de marchand (« Cuisine et Maison » → Maison), ou null si on ne sait pas. */
export function categoryFromMarketplace(name: string | null | undefined): Category | null {
  if (!name) return null;
  const text = plain(name);
  for (const [rule, category] of MARKETPLACE_CATEGORIES) if (rule.test(text)) return category;
  const guess = categorize(name);
  return guess === 'Autre' ? null : guess;
}
