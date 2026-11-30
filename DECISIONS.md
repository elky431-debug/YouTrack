# Décisions techniques

Prises seul, comme demandé dans le prompt de démarrage. Les choix qui touchent au business sont dans `RAPPORT.md`.

1. **Même structure que Tracktout.** Next.js 14, Supabase, Whop, Netlify, mode local sans clés (base JSON, lien de
   connexion à l'écran, paiement simulé), `getRepo()` comme point d'accès unique aux données, nom dans `lib/brand.ts`,
   police Sora et charte (fond blanc, cartes bordées, accent unique) avec le rouge YouTube à la place du rose TikTok.
2. **Netlify plutôt qu'un cron Vercel.** Tracktout est sur Netlify : une fonction planifiée toutes les 15 minutes lance
   une fonction d'arrière-plan (15 min max). `/api/cron/refresh` reste disponible pour un autre planificateur.
3. **Relevé asynchrone.** Un passage Apify sur des centaines de chaînes dure plusieurs minutes : on le lance, on le
   suit à chaque passage de la tâche, on l'enregistre quand il est fini. Paquets de 100 chaînes (un échec n'emporte
   qu'une partie), abandon au bout de 6 h, plafond de dépense `APIFY_MAX_CHARGE_USD` par passage.
4. **Actor Apify réglable et lecture tolérante.** apify.com n'était pas joignable depuis l'environnement de
   développement : le format exact de l'actor n'a pas pu être vérifié. L'actor (`APIFY_ACTOR_ID`) et son entrée
   (`APIFY_INPUT_JSON`) se règlent sans toucher au code, et `lib/data/normalize.ts` lit les formats courants (une ligne
   par produit, une ligne par vidéo avec tableau de produits, objets imbriqués). `npm run apify:test` montre les champs reçus.
5. **Classement = vues gagnées sur la période** par les vidéos qui taguent le produit (relevé quotidien des vues dans
   `daily_views`, gains 7 et 30 jours précalculés sur `videos` après chaque relevé). Vidéo publiée pendant la période :
   toutes ses vues. Suivi commencé en cours de période : vues depuis le premier relevé, avec un message à l'écran
   jusqu'à ce que l'historique soit complet.
6. **Vues fraîches de toutes les vidéos connues** (90 derniers jours) par l'API YouTube Data, même quand le scraper ne
   relit que les 30 dernières vidéos d'une chaîne (1 unité de quota pour 50 vidéos).
7. **Short ou vidéo longue** : d'abord ce que dit le scraper (ou l'adresse `/shorts/`), sinon la durée (≤ 60 s Short,
   > 3 min vidéo longue, entre les deux « format inconnu », compté seulement dans « Tous »).
8. **Même produit, plusieurs vidéos** : clé = ASIN pour Amazon, identifiant de fiche pour Cdiscount et Leroy Merlin,
   sinon adresse sans paramètres de suivi.
9. **Catégories** déduites du titre par mots-clés (aucune source ne les donne de façon fiable), sans accents.
10. **Chaîne sans identifiant connu** (pas de clé YouTube) : enregistrée sous son `@pseudo`, elle prend son vrai
    identifiant `UC…` au premier relevé (vidéos et analyses suivent, statut surveillé gardé).
11. **Catalogue en mémoire 5 minutes** côté serveur (vidé après chaque relevé ou analyse). À remplacer par une vue SQL
    si le catalogue dépasse quelques dizaines de milliers de vidéos.
12. **Whop** : paiement par `checkout_configurations` avec `metadata` {user_id, email, plan}, accès donné par les
    webhooks `membership.*` (signature Standard Webhooks, 5 minutes, idempotence). Places fondateur comptées côté serveur.
13. **Connexion par lien magique uniquement** (pas de mot de passe ni de Google en V1). Admin = adresse dans
    `ADMIN_EMAILS` + rôle `admin` dans `app_metadata` en production.
14. **Actor `s-r/youtube-shopping-scraper`** (export de test du 29 novembre 2026) : une ligne par produit tagué, avec
    les champs de la vidéo (`video_id`, `view_count`, `published_date`, `is_short`) et de la chaîne (`channel_id`,
    `channel_handle`, `subscriber_count`). Clé du produit : `asin`, sinon `merchant_item_id`, sinon `product_id`
    (absent sur certaines lignes). Lien : `final_product_url` (sans redirection Awin), nettoyé.
15. **Liens produits nettoyés** : les liens Amazon tagués portent le code d'affiliation de YouTube
    (`tag=ytadminfrance-21`) ; Tagtout garde `amazon.fr/dp/ASIN` et retire les paramètres de suivi ailleurs.
16. **Import = relevé daté** : `npm run import:apify` enregistre les vues au jour du `fetched_at` de l'export, puis
    recalcule les gains ; il apparaît dans l'historique de l'admin et compte comme « dernier relevé ».
17. **Données d'exemple jamais mélangées aux vraies** : reconnues à leurs adresses de produits fictives, retirées à
    l'import ; sans Apify, le relevé ne touche que les chaînes d'exemple et l'espion ne réanalyse pas une chaîne connue.
    Le bandeau « Données d'exemple » dépend du contenu de la base, plus de la présence du jeton Apify.
18. **Images** : `next/image` avec les domaines précis de `config/image-hosts.mjs` (Amazon, YouTube, Google Shopping,
    marchands) : images redimensionnées et servies par le site, plus de lien direct depuis le navigateur. Un domaine
    inconnu s'affiche sans optimisation (pas d'erreur). Échec de chargement, même avant l'hydratation : repli propre
    (initiale du marchand, icône de lecture, initiale de la chaîne). Miniature d'une vidéo toujours tirée de son identifiant.
19. **Enrichissement Amazon par Nexscope** : route `amazon-market-product-detail` (prix, note, avis, rayon [nom, NodeId],
    rang des ventes, photo), plutôt que `amazon-product-detail` qui n'a pas de catégorie. Marché `fr`, sans historique
    (`includeTrend` 2 : l'historique au-delà de 15 jours double le coût), 10 ASIN par appel, 100 produits au plus par
    passage. Un produit est enrichi une fois puis chaque semaine ; un ASIN inconnu de Nexscope est marqué pour réessayer
    la semaine suivante. Une erreur arrête le passage (au plus un appel raté toutes les 15 minutes). Le rayon Amazon
    s'affiche tel quel ; il ne remplace la catégorie Tagtout des filtres que si elle était « Autre ».
20. **Courbe ou vues par jour** : la courbe d'apparition n'apparaît qu'à partir de 2 jours de relevé réels (les points
    reportés ne comptent pas). Avant, « Vues par jour » = vues de chaque vidéo ÷ jours depuis sa publication (date
    YouTube Data, rattrapée à chaque passage pour les vidéos qui n'en ont pas).
21. **Jamais de champ vide** : carte de chiffre cachée si la valeur est inconnue, « n.c. » discret dans les tableaux,
    colonne Prix cachée si aucun produit affiché n'a de prix.
22. **Entrée exacte de l'actor** `s-r/youtube-shopping-scraper` (schéma public de son build, lu le 30 novembre 2026) :
    `queries` (chaînes, vidéos ou recherches), `geo` FR, `max_products_per_input`, `max_videos_per_channel`,
    `max_videos_per_search`, sans la boutique de la chaîne ni les liens de description. Tarif publié : 0,004 $ par produit.
23. **Budgets Apify** : relevé quotidien des chaînes surveillées limité par `APIFY_DAILY_BUDGET_USD` (10 $ par défaut),
    qui fixe les produits lus par chaîne (5 à 100) et le plafond de chaque passage ; analyse de l'espion limitée à 60
    produits (0,24 $) ; relevé par recherches : 5 $ par défaut, réparti entre les recherches.
24. **Nexscope mesuré** (30 novembre 2026) : 63 crédits pour 1 ASIN, 125 pour 2 dans un même appel : facturation par
    produit, ≈ 63 crédits chacun. Le champ `requestConsumed` de la réponse n'est pas le coût : le coût réel est lu dans le
    journal d'usage du compte après chaque appel, et sert d'estimation pour le suivant. Plafond de crédits par jour
    réglable dans l'admin (`app_settings`), 500 par défaut. Prix en euros (84,99 € pour les AirTags), note sur 5,
    nombre d'avis, rang principal (`salesRank`) ; le rayon renvoyé peut surprendre (AirTags rangés en « Instruments de
    musique et Sono ») : affiché tel quel. Une note sans aucun avis (5/5 pour 0 avis) n'est pas affichée.
25. **Tri par classement des ventes Amazon** : n° 1 d'abord, produits sans classement à la fin ; colonne « Classement
    Amazon » affichée seulement si un produit en a un. Les rangs de rayons différents ne se comparent qu'à titre indicatif.
26. **Offre fondateur = 100 ventes** au total (abonnements résiliés compris), et non 100 abonnements en cours.
27. **Accès offert** par liste d'e-mails (`FREE_ACCESS_EMAILS`) : sûr, la connexion se faisant par lien envoyé à l'adresse.
