# État du projet et choix à confirmer

## Fait (version 1)

- Les trois écrans du cahier des charges : produits gagnants (filtres marchand, catégorie, prix, format, 7/30 jours),
  fiche produit (vidéos, vues, date, courbe d'apparition, enregistrer), espion de chaînes, mes gains (saisie, import
  CSV, totaux par produit et par vidéo). En plus : produits enregistrés, compte, admin, page d'accueil, offres.
- Tables `channels`, `videos`, `products`, `product_tags`, `daily_views`, `user_saved_products`, `user_earnings`
  (+ `profiles`, `subscriptions`, `billing_events`, `channel_scans`, `cron_runs`).
- Relevé quotidien Apify (pays FR) + API YouTube Data, sur Netlify.
- Accès par abonnement Whop, offre fondateur limitée à 100 places.
- Tests unitaires, lint, types et build au vert ; parcours vérifié dans un navigateur (ordinateur et téléphone).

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

## Coûts des services payants (règle du 30 novembre 2026 : moins de 30 $ par mois au démarrage)

**Nexscope** : trois routes comparées sur le même ASIN, coût lu dans le journal d'usage :

| Route | Coût mesuré | Classement des ventes |
| --- | --- | --- |
| `amazon-market-product-detail` (ancienne) | 63 crédits par produit | actuel |
| `amazon-competitor-lookup` | 32 crédits par appel (jusqu'à 40 ASIN) | instantané sur 30 jours, faux (n° 18 au lieu de 2) |
| **`amazon-product-history`** (retenue) | **10 crédits par appel de 1 à 5 ASIN** | actuel (n° 2) |

Soit **2 crédits par produit** en lot de 5 (10 pour un produit seul), ≈ 0,0016 $ par produit au tarif de Tracktout
(19 $ pour 24 000 crédits). Enrichis : produits ouverts ou enregistrés par un abonné, top 50 ; mise à jour mensuelle du
top 30 seulement ; plafond 300 crédits par jour. Ordre de grandeur : top 30 chaque mois = 60 crédits (≈ 0,05 $).

**Apify** : seules les nouvelles vidéos (détectées gratuitement par l'API YouTube) sont lues, une fois chacune, en un
passage par jour, budget 1 $ par jour (dont 0,30 $ gardés pour l'espion). Pire cas : 30 $ par mois si le budget est
entièrement dépensé chaque jour ; en pratique, la plupart des vidéos n'ont aucun produit tagué (0 $). Les 80 $ par jour
estimés avant venaient de l'ancien relevé : 200 chaînes × 100 produits × 0,004 $, chaque jour.

**Garde-fou** : au-delà de 30 $ dépensés sur le mois (Apify + Nexscope), plus aucun appel payant jusqu'au mois suivant ;
alerte dans `/admin` dès que la projection de fin de mois dépasse 30 $.

## Réponses business du 30 novembre 2026 (appliquées)

1. **Droit de rétractation** : case obligatoire « Je demande l'accès immédiat au service et je renonce expressément à
   mon droit de rétractation. » avant le paiement Whop ; CGV mises à jour. À faire relire par un juriste : pour un
   abonnement mensuel, la loi prévoit au minimum le paiement proportionnel du service fourni (L221-25), repris dans les
   CGV à titre de repli. Vérifier que le reçu Whop mentionne la renonciation (confirmation sur support durable,
   L221-13), sinon l'envoyer par e-mail.
2. **Nexscope** : à la demande (top 50 + produits ouverts ou enregistrés), mise à jour mensuelle du top 30, 300 crédits
   par jour.
3. **Apify** : 1 $ par jour, nouvelles vidéos seulement ; chaîne sans produit tagué depuis 60 jours sortie du scan.
4. **Espion** : 3 analyses par abonné et par jour, base servie pendant 7 jours, 10 vidéos au plus.

## Mes concurrents (30 novembre 2026)

Page « Mes concurrents » sous Produits gagnants, mise en avant sur l'accueil avec l'espion. Coût : 0 $ (base existante
+ API YouTube gratuite). Choix supposés, à confirmer :

| Sujet | Ce que fait le code | Où le changer |
| --- | --- | --- |
| Alerte « Surveiller ce concurrent » | Dans l'appli (pastille + « Nouveautés ») et par e-mail via Resend : un résumé par jour au plus, à 8 h, désinscription en un clic (validé le 30 novembre). | `lib/jobs/competitor-digest.ts` |
| Concurrent pas encore relevé chaque jour | Proposé à l'admin (« Chaînes candidates ») : c'est toi qui décides de payer son scan. | `/admin` |
| Découverte de chaînes | 10 recherches YouTube par jour à 7 h (sur 20 permises), chaînes françaises d'au moins 500 abonnés. | `lib/jobs/discover.ts` |
| Niches proposées | Les 12 catégories des produits (Cuisine, Maison, Bricolage, Jardin, Beauté, Santé, High-tech, Mode, Sport, Enfants, Animaux, Auto). | `lib/categories.ts` |

## France + États-Unis et nouveau design (30 novembre 2026)

- Chaque abonné choisit son pays (France ou États-Unis) à l'abonnement, modifiable dans le compte ; chaque page ne montre
  que les chaînes, vidéos et produits de ce pays. Relevés, budgets Apify (1 $ par jour et par pays) et plafonds Nexscope
  séparés, plafond de 30 $ par mois commun aux deux pays.
- Site, appli et e-mail d'alerte en français ou en anglais (langue du navigateur, sélecteur FR | EN). Offres américaines :
  29 $/mois et fondateur 17 $/mois (100 ventes).
- Admin : tableau de comparaison France / États-Unis (inscriptions, abonnés, coûts).
- Design de Tracktout en rouge, blanc et noir, partout (accueil, appli, admin, pages légales, e-mail).

## Gain estimé, revenus directs / indirects, catégories sensibles (30 novembre 2026)

- Chaque produit affiche un **gain estimé par vente** (prix × taux de sa catégorie, par pays), avec un tri et la mention
  « estimation, le taux réel s'affiche dans YouTube Studio ». Taux modifiables dans l'admin.
- **Mes gains** sépare les revenus directs (produits tagués) et indirects (autres produits achetés après un clic).
- Badge **« Catégorie sensible »** (santé, compléments, nicotine, finance, médicaments) avec le rappel de la mention
  publicité / collaboration commerciale ; liste modifiable dans l'admin.

## Offres Créateur, Pro et Marque (1er décembre 2026)

- Créateur 34,99 € (39,99 $), Pro 57,99 € (64,99 $), Marque 149 € (169 $) par mois ; offre fondateur gardée.
- Pro : alertes « produit qui décolle » dans l'e-mail du jour, générateur de scripts Short par IA (30 par mois),
  espion à 10 analyses par jour, export CSV des listes.
- Marque : radar marque (ASIN, liens Amazon ou nom de marque + 5 concurrents, alerte de nouveau créateur) et recherche
  de créateurs (filtres, fiches, listes, export CSV), liens publics seulement, aucune adresse e-mail.
- Page « Pour les marques » (`/marques`). Aucun coût Apify ni Nexscope en plus : tout vient de la base.

## Accueil façon Tracktout (1er décembre 2026)

- **Mêmes photos que Tracktout pour les cartes qui défilent** (demande du 1er décembre) : les 36 photos des cartes de
  secours de Tracktout sont copiées dans Tagtout. Ce sont des produits TikTok Shop : elles sont montrées en cartes
  d'illustration, sans prix ni chiffres, avec la mention « photos de produits d'exemple ». Dès que la base de production
  compte 18 vrais produits tagués avec photo (elle est vide aujourd'hui), les cartes passent toutes seules aux vrais
  produits Tagtout, comme Tracktout le fait avec son radar. À confirmer si tu préfères garder les photos de Tracktout
  pour toujours.
- **Vidéo** : aucune vidéo Tagtout n'existe encore ; le cadre est réservé avec « Vidéo bientôt disponible ». Envoie les
  deux vidéos (créateurs, marques) et je les branche.
- **Marques sur une page à part** (1er décembre, ta demande) : l'accueil est 100 % créateurs, `/marques` garde le contenu
  marque et l'offre Marque à 149 €. Le lien « Marques » du menu du haut est gardé (en plus du lien du pied de page).
- **Logo YouTube Shopping dans le titre** : ajouté à ta demande, avec la mention « Tagtout n'est pas affilié à YouTube ni
  à Google » dans le pied de page. À savoir : les règles de marque de YouTube encadrent strictement l'usage de leurs
  logos par des tiers ; le nom « YouTube Shopping » écrit en texte est moins exposé si Google le demande un jour.
- Noms de chaînes des maquettes inventés (« Maison Malin », « Chez Nina »…), toujours sous l'étiquette « Données
  d'exemple ».

## Anciennes vidéos et calculateur (13 décembre 2026)

- « Vues chez les autres créateurs » = vues totales des vidéos des autres chaînes de la base qui taguent le produit ; un
  produit tagué par personne d'autre n'est pas proposé.
- « 1 analyse par jour » = une nouvelle chaîne par jour ; rouvrir une chaîne déjà analysée (7 jours) est gratuit. Une
  analyse faite par un autre abonné sur la même chaîne depuis moins de 7 jours est réutilisée.
- Fonction ouverte aux offres Pro et Marque (Marque inclut Pro) ; le Créateur voit la page avec l'invitation à passer Pro.
- Barème du calculateur : celui que tu avais déjà donné (identique à ta liste), rayons particuliers gardés (livres 5 %,
  bijoux 5 %, cartes cadeaux 0 %…).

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
| Prix | Créateur 34,99 € / 39,99 $, Pro 57,99 € / 64,99 $, Marque 149 € / 169 $ par mois, TTC, sans essai gratuit ni plan gratuit. | `lib/plans.ts` |
| Offre fondateur | Gardée : le niveau Créateur à 14,90 € / 17 $ à vie, 100 ventes par pays, affichée dans la carte Créateur tant qu'il reste des places. | `lib/plans.ts` |
| Contenu de Marque | Marque inclut tout le Pro (scripts, alertes, espion 10 par jour, exports), en plus du radar et de la recherche de créateurs. | `lib/entitlements.ts` |
| Accès offert (formateurs) | Niveau Pro (pas Marque). Admin : niveau Marque. | `lib/entitlements.ts` |
| « Passe de 1 à 3 créateurs » | Alerte quand un produit atteint 3 créateurs alors qu'il en avait moins 48 h plus tôt ; « vues doublées » seulement à partir de 1 000 vues 48 h avant. Un produit n'est signalé qu'une fois par semaine. | `lib/trending.ts` |
| Changement d'offre | Un abonné Créateur ou Pro peut prendre une offre supérieure depuis Compte ; il résilie lui-même l'ancienne dans Whop (message affiché). | `/abonnement` |
| Places fondateur | **100 ventes** au total (confirmé le 30 novembre) : une résiliation ne libère pas de place. | `remainingSeats` dans `lib/billing/index.ts` |
| Espion | 3 nouvelles analyses payantes par abonné et par 24 h ; une chaîne analysée il y a moins de 7 jours est servie sans nouvelle analyse (et ne compte pas). 10 dernières vidéos lues, seules les jamais scannées partent chez Apify. | `lib/jobs/spy.ts` |
| Chaînes espionnées | Elles ne comptent pas dans les produits gagnants tant que l'admin ne les surveille pas (pour garder un classement 100 % « créateurs français »). | `/admin` |
| Classement | Par vues gagnées sur la période (pas par vues totales) : met en avant ce qui monte maintenant. | `lib/ranking.ts` |
| Pack Tracktout + Tagtout (−30 %) | Pas dans le code : à créer comme offre groupée dans Whop. | Whop |
| Affiliation des formateurs | Programme d'affiliation Whop à 30 % (et non les codes partenaires de Tracktout). | Whop |
| Pays par défaut | Navigateur en anglais (ou autre langue que le français) ⇒ États-Unis proposé à l'abonnement ; français ⇒ France. Toujours modifiable. | `marketForLocale` (`lib/auth/session.ts`) |
| Places fondateur aux États-Unis | 100 ventes à 17 $, comptées à part des 100 françaises. | `lib/plans.ts` |
| Liste de départ US | 100 chaînes candidates américaines au plus, trouvées par les recherches en anglais ; l'admin choisit celles qui entrent dans le relevé. | `lib/jobs/discover.ts` |
| Chiffres de l'accueil en anglais | Faits vrais du produit (2 pays, relevé quotidien, aucune connexion à la chaîne) : pas de chiffre du marché américain non vérifié. | `lib/i18n/messages/en.ts` |
| Admin | Reste en français (usage interne). | — |
| Menu « noir » | Menu à fond blanc, icônes et textes noirs, élément actif rouge ; le noir plein sert aux en-têtes de tableaux, badges forts et bandeaux de l'accueil (plus lisible qu'un menu entièrement noir). Facile à passer en fond noir si tu préfères. | `components/app/sidebar.tsx` |
| Pages légales en anglais | Traduction de courtoisie, le français fait foi ; mêmes champs à compléter. | `app/*/content-en.tsx` |
| Taux Amazon.fr de départ | Barème officiel fourni le 30 novembre. Correspondances supposées avec les catégories Tagtout : Santé = soins personnels (4 %), High-tech = électronique mobile / grand public (2,5 %), Jardin, Enfants (jouets), Animaux et Auto absents du barème donc 3 % ; rayons plus fins reconnus dans le rayon Amazon ou le titre (cartes cadeaux 0 %, consoles 1 %, livres 5 %…). | `/admin` › Taux de commission |
| Promotion interdite en France | Liste de départ : nicotine seulement (cigarettes électroniques, e-liquides, sachets de nicotine, snus, tabac à chauffer). Produits exclus des produits gagnants français, toujours visibles ailleurs avec le badge rouge. À compléter si besoin (chirurgie esthétique, certains produits financiers…). | `/admin` › Promotion interdite en France |
| Taux Amazon.com de départ | Barème standard Amazon Associates : Cuisine et Auto 4,5 % ; Mode 4 % ; Maison, Bricolage, Jardin, Beauté, High-tech, Sport, Enfants, Animaux 3 % ; Santé 1 % ; Autre 4 % ; rayons : livres 4,5 %, bijoux, bagages, Kindle 4 %, informatique 2,5 %, épicerie et consoles 1 %, cartes cadeaux 0 %, musique et handmade 5 %, luxe 10 %. Gros électroménager mis à 3 % (comme Home) : à vérifier. | `/admin` › Taux de commission |
| Catégories sensibles | Liste de départ : Santé (toute la catégorie Tagtout + rayons « Santé » / « Health »), Compléments alimentaires, Nicotine, Finance, Médicaments, avec des mots-clés français et anglais. | `/admin` › Catégories sensibles |
| Revenus sans type | Une commission saisie ou importée sans type est comptée en « direct ». | `lib/csv.ts` |
| Taux de commission | Chaque abonné voit son taux constaté (commission ÷ ventes). Le taux moyen par produit, tous abonnés confondus (« donnée exclusive »), est pour la version 2. | — |
