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
