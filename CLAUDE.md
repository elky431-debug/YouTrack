# CLAUDE.md — Tagtout

Référence de travail. Produit frère de Tracktout (dépôt `elky431-debug/TikTok-shop`) : même stack, mêmes habitudes.

## Le produit

Outil **en français** pour les affiliés **YouTube Shopping** (programme ouvert en France le 13 octobre 2026, dès 500
abonnés) : produits gagnants (les plus tagués par les créateurs français, classés par vues), espion de chaînes, suivi
des gains. Le nom vit dans **une seule constante** : `lib/brand.ts`.

## Règles

1. Données : seulement les données publiques des vidéos, lues par un **service tiers (Apify)** derrière
   `ShoppingDataProvider` (`lib/data/types.ts`) ; jamais de connexion au compte YouTube d'un utilisateur. Champ inconnu = `null`.
2. **Aucune promesse de gains**, pas de faux témoignages, pas de faux chiffres. Données d'exemple toujours signalées
   (bandeau `hasSampleData()`, reconnues à leurs adresses de produits) et jamais mélangées aux vraies : l'import les
   retire, et sans Apify ni le relevé ni l'espion n'ajoutent de vidéos d'exemple à une vraie chaîne.
3. Tout en français, au tutoiement.
4. Accès vérifié **côté serveur** (`requireSubscriber`, `subscribedApiViewer`) ; catalogue lu seulement côté serveur.

## Stack

- Next.js 14 App Router, TypeScript strict, Server Actions. Déploiement Netlify (`netlify.toml`, `netlify/functions/`).
- Supabase (Postgres + Auth lien magique), migrations dans `supabase/migrations/`. Accès aux données uniquement via
  `getRepo()` (`lib/db`) : `SupabaseRepo` (clé service_role) ou `LocalRepo` (fichier JSON, mode local sans clés).
- Données : `lib/data/apify.ts` (actor réglable : `APIFY_ACTOR_ID`, `APIFY_INPUT_JSON`), lecture tolérante
  `lib/data/normalize.ts`, `lib/data/youtube.ts` (API YouTube Data), `lib/data/sample.ts` (données d'exemple).
- Relevé : `lib/jobs/refresh.ts` (`tick`, toutes les 15 min), `lib/jobs/ingest.ts`, `lib/jobs/spy.ts` (espion).
- Enrichissement Amazon : `lib/data/nexscope.ts` (route `amazon-market-product-detail`, marché `fr`, 10 ASIN par appel),
  `lib/jobs/enrich-amazon.ts` (une fois par produit puis chaque semaine, dans `tick` et après un import).
- Images : `next/image` sur les domaines de `config/image-hosts.mjs` (+ `IMAGE_HOSTS`), composants `ProductThumb`,
  `VideoThumb` (toujours `i.ytimg.com/vi/<id>/hqdefault.jpg`), `ChannelAvatar` : jamais d'image cassée, repli sur l'initiale.
- États vides : jamais « null », « undefined » ni « — » à l'écran. Valeur inconnue : champ caché (`Stat` à `null`,
  `Rating`, `FormatBadge`) ou `Missing` (« n.c. ») dans un tableau.
- Relevé par recherches : `npm run releve:recherches` (`data/recherches-fr.txt`, plafond 5 $, export gardé dans
  `data/apify/`). Entrée exacte de l'actor `s-r/youtube-shopping-scraper` dans `buildActorInput` (schéma public lu le
  30/11/2026 : `queries`, `geo`, `max_products_per_input`… ; 0,004 $ par produit). Budget du relevé quotidien :
  `APIFY_DAILY_BUDGET_USD`. Plafond Nexscope par jour : `lib/nexscope-budget.ts`, réglable dans `/admin` (table
  `app_settings`) ; coût réel lu dans le journal d'usage de Nexscope (≈ 63 crédits par produit, facturé par ASIN).
- Accès offert (formateurs) : `FREE_ACCESS_EMAILS`. Offre fondateur : 100 ventes au total (`countPlanSales`).
- Pages légales : `/mentions-legales`, `/cgv`, `/confidentialite` (champs `<Todo>` à remplir). Mise en production :
  `docs/mise-en-production.md`.
- Dans le conteneur Claude Code, Node n'utilise le proxy réseau qu'avec `NODE_USE_ENV_PROXY=1` (scripts qui appellent
  Apify ou Nexscope). Clés locales dans `.env.local`, jamais commité.
- Import d'un export Apify : `npm run import:apify -- export.json` (`lib/jobs/import.ts`, retrait des exemples dans
  `lib/jobs/purge-sample.ts`). Format de l'actor `s-r/youtube-shopping-scraper` : `tests/fixtures/`.
- Calculs purs et testés : `lib/gains.ts` (vues gagnées 7/30 j), `lib/ranking.ts` (classement, fiche, espion),
  `lib/csv.ts` (import des gains), `lib/earnings.ts`, `lib/merchants.ts`, `lib/categories.ts`.
- Paiement : Whop (`lib/billing/whop.ts`, webhook `/api/whop/webhook`), offres dans `lib/plans.ts` ; simulé en local.
- UI : Tailwind (tokens dans `app/globals.css`), police Sora, Recharts pour la courbe, icônes lucide-react.

## Façon de travailler

- `npm run lint`, `npm test` et `npm run build` passent avant chaque commit.
- Décisions techniques ⇒ `DECISIONS.md`. Choix business supposés ⇒ `RAPPORT.md`.
- Clé manquante ⇒ on continue avec le mode local / les données d'exemple.
