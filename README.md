# Tagtout

L'outil français des affiliés **YouTube Shopping** : les produits que les créateurs français taguent et qui font des
vues, l'espion de chaînes concurrentes et le suivi des commissions. Produit frère de Tracktout (TikTok Shop), même
stack : Next.js 14, Supabase, Whop, Netlify.

## Démarrer en local (sans aucune clé)

```bash
npm install
```

```bash
npm run seed
```

```bash
npm run dev
```

Ouvre http://localhost:3000, clique « Connexion » et entre `demo@tagtout.local` (abonné fondateur) ou
`admin@tagtout.local` (admin), mot de passe `tagtout-local`, ou crée un compte sur `/inscription`. En local, le lien
« mot de passe oublié » s'affiche à l'écran, la base est un fichier JSON
(`.data/local-db.json`), les données sont des **données d'exemple** (signalées par un bandeau tant qu'il en reste dans
la base) et le paiement est simulé. Pour travailler sur de vraies données sans clé Apify, importe un export (ci-dessous).

## Les écrans (version 1)

| Écran | Adresse | Ce qu'il fait |
| --- | --- | --- |
| Produits gagnants | `/app/produits` | Produits tagués par les chaînes surveillées, classés par vues gagnées sur 7 ou 30 jours. Filtres : marchand, catégorie, prix, format (Short / vidéo longue), recherche, tri. |
| Fiche produit | `/app/produits/[id]` | Vidéos qui taguent le produit, vues, dates, courbe d'apparition, bouton « Enregistrer ». |
| Espion de chaînes | `/app/espion` | On colle l'adresse d'une chaîne : analyse à la demande (Apify), tous les produits tagués avec les vues de chaque vidéo. |
| Mes gains | `/app/gains` | Saisie ou import CSV des commissions, totaux par produit, par vidéo et par mois, taux de commission constaté. |
| Enregistrés | `/app/enregistres` | Les produits gardés. |
| Compte | `/app/compte` | Abonnement (gestion sur Whop), déconnexion. |
| Admin | `/admin` | Chaînes surveillées (ajout en masse), chaînes espionnées, relevé manuel, historique des relevés et coûts Apify. |
| Offres | `/abonnement` | Tagtout 24,90 €/mois, offre fondateur 14,90 €/mois à vie (100 places). |

## D'où viennent les données

1. Une liste de chaînes françaises à surveiller, ajoutée dans `/admin` ou avec `npm run channels:import -- chaines.txt`.
2. Une tâche planifiée Netlify (`netlify/functions/refresh-tick.mts`, toutes les 15 minutes) lance la fonction
   d'arrière-plan `refresh-background`, qui :
   - lance chaque jour à partir de 5 h (Paris) un passage Apify par paquet de 100 chaînes (pays FR) ;
   - enregistre les passages terminés : chaînes, vidéos, produits, tags et vues du jour ;
   - met à jour les vues des vidéos connues avec l'API YouTube Data, puis recalcule les vues gagnées sur 7 et 30 jours ;
   - termine les analyses de l'espion restées en cours.
3. L'API YouTube Data complète chaînes et vidéos (abonnés, titre, date de publication, durée) et rattrape les dates
   manquantes à chaque passage.
4. Nexscope enrichit les produits Amazon (prix, note, nombre d'avis, rayon Amazon, rang des ventes, photo) : une fois
   par produit, puis une mise à jour par semaine (`NEXSCOPE_API_KEY`, route `amazon-market-product-detail`, marché `fr`).

`/api/cron/refresh` fait la même chose pour un autre planificateur (cron Vercel, GitHub Actions), avec
`Authorization: Bearer $CRON_SECRET` (`?force=1` relance le relevé du jour).

## Importer un export Apify

Un export du jeu de données d'un passage Apify (bouton « Export » › JSON dans la console Apify) s'importe comme un relevé :

```bash
npm run import:apify -- export.json
```

- chaînes, vidéos, produits, tags et vues (datées du `fetched_at` de l'export) sont enregistrés, sans doublon si on
  réimporte le même fichier ;
- les chaînes du fichier rejoignent la liste surveillée (`--ne-pas-surveiller` pour l'éviter) ;
- les données d'exemple du seed sont retirées pour ne jamais mélanger fictif et réel (`--garder-exemple` pour les garder) ;
- la base est Supabase si ses clés sont dans `.env.local`, sinon la base locale. Plusieurs fichiers à la suite : `npm run import:apify -- a.json b.json`.

Format reconnu : celui de l'actor `s-r/youtube-shopping-scraper` (testé le 29 novembre 2026) et les formats courants
(une ligne par produit, une ligne par vidéo avec ses produits, JSON Lines).

## Mettre en production

Guide complet, étape par étape (Supabase, Whop, Netlify, domaine, données) : **`docs/mise-en-production.md`**.
Résumé :

1. **Apify d'abord** (le cahier des charges le demande avant tout) : mets `APIFY_TOKEN` dans `.env.local`, puis
   lance le test sur une dizaine de chaînes françaises qui taguent déjà des produits :

   ```bash
   npm run apify:test -- https://www.youtube.com/@chaine1 https://www.youtube.com/@chaine2
   ```

   Le script affiche l'entrée envoyée, les champs renvoyés par l'actor, ce que Tagtout en comprend et le coût. L'actor
   par défaut est `s-r/youtube-shopping-scraper` ; ses champs de sortie sont reconnus, mais son entrée (adresses de
   chaînes) reste à confirmer : si l'actor attend d'autres noms de champs, règle `APIFY_INPUT_JSON`.
2. **Supabase** : crée le projet, applique `supabase/migrations/0001_init.sql` puis `0002_amazon_enrichment.sql` (éditeur SQL ou `supabase db push`),
   active la connexion par e-mail et mot de passe sans confirmation d'e-mail (Auth › Providers › Email, « Confirm
   email » désactivé) et ajoute `<site>/**` aux adresses de retour (détail : `docs/mise-en-production.md`). Pour l'admin : ajoute ton adresse à `ADMIN_EMAILS` et pose `{"role": "admin"}` dans `app_metadata` de ton
   compte (Auth › Users).
3. **Whop** : mets `WHOP_API_KEY`, puis :

   ```bash
   npm run whop:setup -- --webhook=https://ton-domaine.fr
   ```

   Il crée le produit, les offres `tagtout_mensuel` (24,90 €) et `fondateur_mensuel` (14,90 €) et le webhook. Recopie le
   secret du webhook dans `WHOP_WEBHOOK_SECRET`. L'affiliation à 30 % des formateurs se règle dans le tableau de bord
   Whop (programme d'affiliation), pas dans le code.
4. **Netlify** : relie le dépôt, renseigne les variables de `.env.example` (dont `CRON_SECRET` et
   `NEXT_PUBLIC_SITE_URL`). Les fonctions planifiées se déploient seules.
5. **Chaînes** : ajoute les 200 premières chaînes dans `/admin`, puis « Lancer le relevé maintenant ».

## Commandes

```bash
npm run dev            # appli en local
npm run seed           # données d'exemple (mode local)
npm run build          # build de production
npm run lint           # ESLint + TypeScript
npm test               # tests unitaires (Vitest)
npm run refresh        # un passage de la tâche planifiée (-- --force pour relancer le relevé du jour)
npm run apify:test     # test de l'actor Apify sur quelques chaînes
npm run import:apify -- export.json     # importe un export Apify et surveille ses chaînes
npm run releve:recherches               # relevé « découverte » par recherches YouTube (plafond 5 $), import compris
npm run enrich:amazon  # enrichit les produits Amazon par Nexscope (-- --tout pour tout refaire)
npm run channels:import -- chaines.txt  # ajoute des chaînes à surveiller
npm run whop:setup     # produit, offres et webhook Whop
```

Les choix techniques sont dans `DECISIONS.md`, les choix business supposés et l'état du projet dans `RAPPORT.md`.
