# CLAUDE.md — Tagtout

Référence de travail. Produit frère de Tracktout (dépôt `elky431-debug/TikTok-shop`) : même stack, mêmes habitudes.

## Le produit

Outil **en français** pour les affiliés **YouTube Shopping** (programme ouvert en France le 13 octobre 2026, dès 500
abonnés) : **mes concurrents** (argument principal), espion de chaînes, produits gagnants (les plus tagués par les
créateurs français, classés par vues), suivi des gains. Message : « Vois ce que tes concurrents taguent sur YouTube et
ce qui leur rapporte des vues. » Jamais « les produits les plus vendus » : on n'a pas les ventes. Le nom vit dans
**une seule constante** : `lib/brand.ts`.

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
- **Règle des coûts** (30 novembre 2026) : Apify + Nexscope < 30 $ par mois au démarrage, chaque appel payant justifié.
  Registre `lib/costs.ts` (jour, mois, projection, alerte dans `/admin`, plus aucun appel payant au-delà de
  `COST_MONTHLY_LIMIT_USD`). `DECISIONS.md` 28-40.
- Relevé : `lib/jobs/refresh.ts` (`tick`, toutes les 15 min), `lib/jobs/ingest.ts`, `lib/jobs/video-scan.ts`. Nouvelles
  vidéos détectées gratuitement par l'API YouTube (playlist des mises en ligne), file `video_queue`, UN passage Apify
  par jour sur les adresses des vidéos jamais scannées des chaînes actives (tag dans les 60 jours), budget
  `APIFY_DAILY_BUDGET_USD` (1 $, dont `APIFY_SPY_RESERVE_USD` 0,30 $ pour l'espion). Vues : API YouTube uniquement.
- Espion `lib/jobs/spy.ts` : 3 analyses payantes par jour, chaîne servie depuis la base pendant 7 jours, 10 vidéos au plus.
- Mes concurrents (`/app/concurrents`, juste sous Produits gagnants ; `DECISIONS.md` 41-46) : calculs purs dans
  `lib/competitors.ts` (niche, classement 30 j / progression, fiche, produits manquants, nouveautés), niche d'une
  chaîne par `lib/jobs/competitor-profile.ts` (API YouTube), découverte de chaînes `lib/jobs/discover.ts`
  (`search.list`, quota `YOUTUBE_SEARCH_DAILY_UNITS`) → candidates de l'admin, jamais directement dans le relevé.
  Tables `user_competitor_profiles`, `user_watched_competitors`, `channel_candidates` (migration 0005). Aucune
  dépense Apify ni Nexscope.
- Alertes e-mail des concurrents (`DECISIONS.md` 47-50) : Resend par API REST (`lib/email/send.ts`), un résumé par
  abonné et par jour au plus à partir de 8 h (`lib/jobs/competitor-digest.ts`, table `email_digests`, migration 0006),
  désinscription signée `lib/unsubscribe.ts` (`/desinscription`, `/api/desinscription` en un clic RFC 8058), webhook
  rebonds/plaintes `/api/resend/webhook`. Sans clé : `.data/emails/` en local, rien en production.
- Enrichissement Amazon : `lib/data/nexscope.ts` (route `amazon-product-history`, domaine 4 = France, 10 crédits par
  appel de 1 à 5 ASIN), `lib/jobs/enrich-amazon.ts` (produits ouverts ou enregistrés + top 50 jamais enrichis, mise à
  jour mensuelle du top 30, lots de 5, plafond 300 crédits par jour réglable dans `/admin`).
- Images : `next/image` sur les domaines de `config/image-hosts.mjs` (+ `IMAGE_HOSTS`), composants `ProductThumb`,
  `VideoThumb` (toujours `i.ytimg.com/vi/<id>/hqdefault.jpg`), `ChannelAvatar` : jamais d'image cassée, repli sur l'initiale.
- États vides : jamais « null », « undefined » ni « — » à l'écran. Valeur inconnue : champ caché (`Stat` à `null`,
  `Rating`, `FormatBadge`) ou `Missing` (« n.c. ») dans un tableau.
- Relevé par recherches : `npm run releve:recherches` (`data/recherches-fr.txt`, plafond 5 $, export gardé dans
  `data/apify/`). Entrée exacte de l'actor `s-r/youtube-shopping-scraper` dans `buildActorInput` (schéma public lu le
  30/11/2026 : `queries`, `geo`, `max_products_per_input` 20, seulement `include_tagged_products` et `include_shorts` ;
  0,004 $ par produit). Plafond Nexscope par jour : `lib/nexscope-budget.ts`, réglable dans `/admin` (table
  `app_settings`) ; coût réel lu dans le journal d'usage de Nexscope (facturé par appel).
- Paiement : case obligatoire de renonciation au droit de rétractation (`lib/withdrawal.ts`,
  `components/billing/checkout-offers.tsx`), vérifiée côté serveur, enregistrée (`user_consents`) et jointe au paiement Whop.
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
