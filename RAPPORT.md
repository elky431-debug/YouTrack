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

## Enrichissement Amazon (Nexscope) — testé en vrai le 30 novembre 2026

Clé validée : 6 des 9 produits Amazon de la base locale enrichis (prix, note, avis, classement des ventes, rayon,
photo). Coût réel : **≈ 63 crédits par produit** (125 pour 2), lu dans le journal d'usage de Nexscope. Solde au moment
du test : 12 456 crédits. Plafond par jour : 500 par défaut, réglable dans `/admin` ; les 3 produits restants passent le
lendemain (ou tout de suite en relevant le plafond).

Attention à l'échelle : la mise à jour hebdomadaire coûte 63 crédits par produit et par semaine. 500 produits Amazon =
≈ 31 500 crédits par semaine, bien au-delà du solde actuel. Voir les questions ci-dessous.

## Questions business ouvertes

1. **Droit de rétractation** (CGV, article 5) : garder le remboursement sur demande pendant 14 jours, ou demander une
   renonciation cochée avant le paiement (accès immédiat) ?
2. **Plafond Nexscope** : 500 crédits par jour (≈ 8 produits) suffisent-ils ? Faut-il un forfait Nexscope plus gros, ou
   ne mettre à jour chaque semaine que les produits encore classés dans les produits gagnants ?
3. **Budget Apify du relevé quotidien** : 10 $ par jour (≈ 300 $ par mois) par défaut (`APIFY_DAILY_BUDGET_USD`).
4. **Espion** : 10 analyses par abonné et par jour, 0,24 $ au plus chacune (≈ 72 $ par mois pour un abonné qui les
   utiliserait toutes, pour un abonnement à 24,90 €).

## À faire avant le lancement (dans l'ordre du plan)

1. **Tester l'actor Apify sur 10 chaînes** (`npm run apify:test`) : le format de sortie de `s-r/youtube-shopping-scraper`
   est maintenant reconnu (export du 29 novembre) ; restent l'entrée par adresses de chaînes et les prix.
2. Choisir le nom et vérifier le domaine, puis renseigner `NEXT_PUBLIC_SITE_URL`.
3. Créer Supabase, Whop (`npm run whop:setup`), Netlify ; régler le programme d'affiliation à 30 % dans Whop.
4. Lister les 200 premières chaînes et les ajouter dans `/admin`.
5. Pages légales : rédigées (`/mentions-legales`, `/cgv`, `/confidentialite`), champs `[À COMPLÉTER]` à remplir.
6. Logo définitif (le logo actuel est provisoire).

## Choix business supposés (à confirmer)

| Sujet | Ce que fait le code | Où le changer |
| --- | --- | --- |
| Prix | Tagtout 24,90 €/mois, fondateur 14,90 €/mois à vie, TTC, sans essai gratuit ni plan gratuit (comme Tracktout). | `lib/plans.ts` |
| Places fondateur | **100 ventes** au total (confirmé le 30 novembre) : une résiliation ne libère pas de place. | `remainingSeats` dans `lib/billing/index.ts` |
| Espion | 10 nouvelles analyses par abonné et par 24 h ; une chaîne analysée il y a moins de 24 h est servie sans nouvelle analyse (et ne compte pas). 50 dernières vidéos lues. | `lib/jobs/spy.ts` |
| Chaînes espionnées | Elles ne comptent pas dans les produits gagnants tant que l'admin ne les surveille pas (pour garder un classement 100 % « créateurs français »). | `/admin` |
| Classement | Par vues gagnées sur la période (pas par vues totales) : met en avant ce qui monte maintenant. | `lib/ranking.ts` |
| Pack Tracktout + Tagtout (−30 %) | Pas dans le code : à créer comme offre groupée dans Whop. | Whop |
| Affiliation des formateurs | Programme d'affiliation Whop à 30 % (et non les codes partenaires de Tracktout). | Whop |
| Taux de commission | Chaque abonné voit son taux constaté (commission ÷ ventes). Le taux moyen par produit, tous abonnés confondus (« donnée exclusive »), est pour la version 2. | — |
