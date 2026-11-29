# État du projet et choix à confirmer

## Fait (version 1)

- Les trois écrans du cahier des charges : produits gagnants (filtres marchand, catégorie, prix, format, 7/30 jours),
  fiche produit (vidéos, vues, date, courbe d'apparition, enregistrer), espion de chaînes, mes gains (saisie, import
  CSV, totaux par produit et par vidéo). En plus : produits enregistrés, compte, admin, page d'accueil, offres.
- Tables `channels`, `videos`, `products`, `product_tags`, `daily_views`, `user_saved_products`, `user_earnings`
  (+ `profiles`, `subscriptions`, `billing_events`, `channel_scans`, `cron_runs`).
- Relevé quotidien Apify (pays FR) + API YouTube Data, sur Netlify.
- Accès par abonnement Whop, offre fondateur limitée à 100 places.
- 47 tests unitaires, lint, types et build au vert ; parcours vérifié dans un navigateur (ordinateur et téléphone).

## Premier export Apify (29 novembre 2026)

Actor `s-r/youtube-shopping-scraper`, pays FR, recherche « test produit amazon » : 10 produits, 3 vidéos, 3 chaînes
(Laura R, La Sélec', Les Tests de Cyril), importés avec `npm run import:apify` et ajoutés aux chaînes surveillées.

- **Aucun prix** dans l'export (`price` et `price_text` vides, `enrichment_level` 1) : la colonne Prix et le filtre de
  prix restent vides. À vérifier dans les réglages de l'actor (niveau d'enrichissement plus élevé ?).
- 9 produits Amazon et 1 SharkNinja (via Awin) ; 3 vidéos longues, aucun Short dans ce test.
- Le passage a été lancé sur une **recherche** (`input`), pas sur des adresses de chaînes : l'entrée de l'actor pour
  une liste de chaînes reste à confirmer (`APIFY_INPUT_JSON`).
- Un produit (Cozy Stickers, vidéo du 25 octobre) n'apparaît pas encore dans les produits gagnants : le classement
  compte les vues gagnées depuis le début du suivi, il apparaîtra au prochain relevé si la vidéo continue de monter.
  Il reste visible dans l'espion et sur sa fiche.

## Enrichissement Amazon (Nexscope)

Codé d'après la documentation officielle de Nexscope, **sans appel réel** : la clé n'est pas disponible dans
l'environnement de développement. À faire :

1. mettre `NEXSCOPE_API_KEY` dans les variables Netlify (et dans `.env.local` pour les scripts) ;
2. appliquer `supabase/migrations/0002_amazon_enrichment.sql` ;
3. lancer `npm run enrich:amazon` une première fois et vérifier une fiche (prix en euros, note, rayon en français).
   Si un champ ne remonte pas comme prévu, le format réel de la réponse est à confronter à `lib/data/nexscope.ts`.

Coût : non publié par Nexscope pour cette route ; le champ `costToken` de la réponse le donne à chaque appel.

## À faire avant le lancement (dans l'ordre du plan)

1. **Tester l'actor Apify sur 10 chaînes** (`npm run apify:test`) : le format de sortie de `s-r/youtube-shopping-scraper`
   est maintenant reconnu (export du 29 novembre) ; restent l'entrée par adresses de chaînes et les prix.
2. Choisir le nom et vérifier le domaine, puis renseigner `NEXT_PUBLIC_SITE_URL`.
3. Créer Supabase, Whop (`npm run whop:setup`), Netlify ; régler le programme d'affiliation à 30 % dans Whop.
4. Lister les 200 premières chaînes et les ajouter dans `/admin`.
5. Pages légales (mentions légales, CGV, confidentialité) : pas encore faites.
6. Logo définitif (le logo actuel est provisoire).

## Choix business supposés (à confirmer)

| Sujet | Ce que fait le code | Où le changer |
| --- | --- | --- |
| Prix | Tagtout 24,90 €/mois, fondateur 14,90 €/mois à vie, TTC, sans essai gratuit ni plan gratuit (comme Tracktout). | `lib/plans.ts` |
| Places fondateur | 100 abonnements fondateur **en cours** : une résiliation libère une place. L'autre lecture (100 ventes au total) se règle en comptant tous les abonnements. | `remainingSeats` dans `lib/billing/index.ts` |
| Espion | 10 nouvelles analyses par abonné et par 24 h ; une chaîne analysée il y a moins de 24 h est servie sans nouvelle analyse (et ne compte pas). 50 dernières vidéos lues. | `lib/jobs/spy.ts` |
| Chaînes espionnées | Elles ne comptent pas dans les produits gagnants tant que l'admin ne les surveille pas (pour garder un classement 100 % « créateurs français »). | `/admin` |
| Classement | Par vues gagnées sur la période (pas par vues totales) : met en avant ce qui monte maintenant. | `lib/ranking.ts` |
| Pack Tracktout + Tagtout (−30 %) | Pas dans le code : à créer comme offre groupée dans Whop. | Whop |
| Affiliation des formateurs | Programme d'affiliation Whop à 30 % (et non les codes partenaires de Tracktout). | Whop |
| Taux de commission | Chaque abonné voit son taux constaté (commission ÷ ventes). Le taux moyen par produit, tous abonnés confondus (« donnée exclusive »), est pour la version 2. | — |
