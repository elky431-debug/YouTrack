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

## Coûts (30 novembre 2026) : moins de 30 $ par mois au démarrage, chaque appel payant justifié

28. **Apify ne lit que des vidéos nouvelles**, une seule fois chacune. La détection est gratuite : playlist des mises en
    ligne de chaque chaîne (`playlistItems.list`, identifiant `UU` + fin de l'identifiant de chaîne, 1 unité de quota).
    Les vidéos inconnues entrent dans la file `video_queue` ; un passage Apify reçoit leurs adresses (jamais une chaîne
    entière). Une vidéo scannée garde `scanned_at` et n'est jamais rescannée, même par l'espion.
29. **Un seul passage Apify par jour** (5 h, Paris) pour toutes les nouvelles vidéos des chaînes surveillées et actives,
    les plus récentes d'abord, dans la limite du budget : `APIFY_DAILY_BUDGET_USD` (1 $) moins la réserve de l'espion
    (`APIFY_SPY_RESERVE_USD`, 0,30 $) moins ce qui est déjà dépensé. Le nombre de vidéos suit le coût moyen mesuré d'une
    vidéo (moyenne lissée, 0,01 $ au départ). Les vidéos en file d'une chaîne non suivie (espion refusé) ou devenue
    inactive ne sont jamais prises par le relevé.
30. **Entrée de l'actor** : `include_tagged_products` et `include_shorts` seulement ; `include_store_tab`,
    `include_product_shelf` et `include_description_links` coupés ; `max_products_per_input` 20. Pire coût d'une
    vidéo : 20 × 0,004 $ = 0,08 $.
31. **Passage coupé par son plafond** (coût ≥ 98 % du plafond) : seules les vidéos qui ont renvoyé des produits sont
    marquées scannées ; les autres retournent dans la file (les relire ne coûte rien si elles n'ont aucun produit).
32. **Vues mises à jour par l'API YouTube Data uniquement** (vidéos avec produits des 90 derniers jours, 1 unité pour
    50 vidéos), jamais par Apify. Sans clé YouTube, aucun appel Apify (ni relevé ni espion), message clair.
33. **Chaîne inactive** : aucun produit tagué depuis 60 jours (ou ajoutée depuis plus de 60 jours sans aucun tag) :
    plus de détection ni de scan ; ses vidéos connues restent suivies gratuitement.
34. **D'où venaient les 80 $ par jour** : l'ancien relevé relisait chaque jour les chaînes entières : 200 chaînes ×
    100 produits par chaîne (`max_products_per_input`) × 0,004 $ = 80 $ par passage, en repayant chaque jour les
    produits des vidéos déjà connues.
35. **Espion** : 3 analyses payantes par abonné et par 24 h ; une chaîne analysée depuis moins de 7 jours est servie
    depuis la base ; seules ses 10 dernières vidéos sont lues (gratuitement) et seules celles jamais scannées partent
    chez Apify. Pas de nouvelle vidéo = pas d'appel et pas de quota consommé. Plafond du passage : nombre de vidéos ×
    0,08 $, dans le budget du jour.
36. **Nexscope : route `amazon-product-history`** après comparaison mesurée sur le même ASIN (journal d'usage) :
    `amazon-market-product-detail` 63 crédits par produit ; `amazon-competitor-lookup` 32 crédits par appel mais
    classement d'un instantané de 30 jours (n° 18 au lieu du n° 2) ; `amazon-product-history` 10 crédits par appel de
    1 à 5 ASIN (domaine 4 = France, `history` 0), classement actuel. Soit 2 crédits par produit en lot de 5.
37. **Enrichissement à la demande** : produits ouverts ou enregistrés par un abonné, puis top 50 des produits gagnants
    (7 jours) jamais enrichis ; un ASIN n'est enrichi qu'une fois (inconnu de Nexscope : marqué fait). Mise à jour une
    fois par mois, seulement pour le top 30. Les appels sont remplis par 5 ; une demande seule attend une heure au plus
    qu'un lot se forme. Plafond par jour : 300 crédits (réglable dans l'admin).
38. **Registre des coûts** (`lib/costs.ts`, table `app_settings`) : coût réel de chaque passage Apify (`usageTotalUsd`) et
    crédits Nexscope facturés, par jour et par mois (Paris) ; dollars Nexscope au tarif `NEXSCOPE_USD_PER_CREDIT`
    (forfait de Tracktout par défaut : 19 $ pour 24 000 crédits). Projection linéaire de fin de mois, alerte dans
    l'admin au-delà de `COST_MONTHLY_LIMIT_USD` (30 $) ; plafond atteint = plus aucun appel payant jusqu'au mois suivant
    (relevé, espion, Nexscope et relevé par recherches).
39. **Plafond d'un passage manuel** (`APIFY_MAX_CHARGE_USD`) : 1 $ par défaut (50 $ avant). Relevé par recherches :
    20 produits au plus par recherche, plafond = le plus petit entre `--plafond` et ce qui reste du mois.
40. **Renonciation au droit de rétractation** : case obligatoire, jamais cochée d'avance, au-dessus des deux offres ; les
    boutons restent inactifs sans elle et le serveur refuse le paiement sans elle. Texte exact et date enregistrés
    (`user_consents`) et joints aux métadonnées du paiement Whop (`renonciation_retractation`). CGV, article 5 :
    renonciation (L221-25 et L221-28) et, à titre de repli, montant proportionnel au service fourni.

## Mes concurrents (30 novembre 2026) : aucune dépense Apify ni Nexscope

41. **Niche d'une chaîne d'abonné** : catégories des produits qu'elle tague déjà dans la base (×3) et titres de ses 30
    dernières vidéos lus par l'API YouTube Data (×1, mêmes règles de mots-clés que les produits) ; la niche = la
    catégorie la plus forte, « Autre » exclue. Sans indice : l'abonné choisit dans la liste (jamais de niche inventée).
    La chaîne de l'abonné n'est ni ajoutée à la base ni scannée.
42. **Concurrents** = toutes les chaînes de la base (surveillées ou analysées par l'espion) qui taguent au moins un
    produit de la niche, sauf celle de l'abonné. Classement par vues gagnées sur 30 jours par leurs vidéos avec
    produits, ou par progression : vues par jour des 7 derniers jours comparées aux 23 jours d'avant (« Nouveau » s'il
    n'y avait rien avant). Ce sont des vues, jamais des ventes : on n'a pas les ventes.
43. **« Produits qu'il tague et que tu ne tagues pas encore »** : comparaison avec la chaîne de l'abonné si elle est
    dans la base ; sinon la liste complète, avec le lien vers l'espion pour l'analyser (coût de l'espion habituel,
    à l'initiative de l'abonné).
44. **Surveiller un concurrent** : alerte dans l'appli (pastille du menu + « Nouveautés ») pour chaque vidéo avec
    produits publiée et relevée après la mise en surveillance (un jour de marge). Rien n'est relevé exprès : elles
    arrivent avec le relevé quotidien ou l'espion. Un concurrent que Tagtout ne relève pas chaque jour est proposé à
    l'admin (liste des candidates, origine « abonné »). Pas d'e-mail pour l'instant (aucun service d'e-mail branché
    en dehors de la connexion).
45. **Découverte de chaînes** : `search.list` de l'API YouTube Data (100 unités par recherche ; vidéos françaises des
    30 derniers jours, les plus vues), 4 mots-clés par niche (`NICHE_KEYWORDS`), niches des abonnés d'abord, un mot-clé
    jamais recherché deux fois en 7 jours. Part du quota réservée : `YOUTUBE_SEARCH_DAILY_UNITS` (2 000 unités = 20
    recherches sur les 10 000 du quota quotidien ; le reste ≈ 300 unités par jour pour 200 chaînes). Une fois par jour à
    7 h (Paris), 10 recherches au plus, ou à la demande dans l'admin (5). Chaînes retenues : françaises ou sans pays,
    500 abonnés au moins (ou nombre caché), absentes de la base. Elles vont dans `channel_candidates` ; seul l'admin
    les ajoute aux chaînes surveillées (et donc au relevé payant). Une chaîne ignorée n'est jamais reproposée.
46. **Accueil** : message principal « Vois ce que tes concurrents taguent sur YouTube et ce qui leur rapporte des
    vues. » ; Mes concurrents et l'espion en avant ; mention explicite que les ventes des autres créateurs ne sont pas
    publiques et ne sont pas inventées.

## Alertes e-mail des concurrents (30 novembre 2026)

47. **Resend par son API REST** (`POST https://api.resend.com/emails`, en-tête `Idempotency-Key`), sans SDK ni
    React Email : un seul appel, testable, HTML en tableaux et styles en ligne + version texte. Variables
    `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` (facultative). Sans clé : en local, l'e-mail est rangé dans
    `.data/emails/` ; en production, rien n'est envoyé ni compté comme envoyé.
48. **Un e-mail par abonné et par jour au plus** (`lib/jobs/competitor-digest.ts`, à partir de 8 h Paris, après le
    relevé de 5 h) : la ligne du jour est réservée dans `email_digests` (unique par abonné, type et jour) AVANT l'envoi,
    plus la clé d'idempotence Resend. Contenu : toutes les vidéos avec produits des concurrents surveillés relevées
    depuis le résumé précédent (repère = l'heure de lecture du catalogue, rien n'est perdu ni envoyé deux fois), 15
    détaillées au plus. Rien de nouveau = pas d'e-mail. Abonnement actif (ou accès offert / admin) exigé. Envois
    espacés de 0,6 s (débit Resend), une nouvelle tentative après un 429.
49. **Désinscription** comme Tracktout : lien signé HMAC (abonné + liste, clé `APP_SIGNING_SECRET` sinon `CRON_SECRET`)
    vers `/desinscription` (bouton de confirmation : les antivirus de messagerie ouvrent les liens) et en-têtes RFC 8058
    `List-Unsubscribe` + `List-Unsubscribe-Post` vers `/api/desinscription` (un clic, exigé par Gmail et Yahoo).
    Réglage aussi dans le compte. Pas de pixel de suivi ni de suivi des clics.
50. **Webhook Resend** `/api/resend/webhook` (signature Svix, `RESEND_WEBHOOK_SECRET`) : rebond définitif = alertes en
    pause pour cette adresse ; plainte pour spam = désinscription.

## Multi-pays : France et États-Unis (30 novembre 2026)

51. **Marché par abonné** (`lib/markets.ts`) : `FR` (principal) ou `US` (test à petit budget), choisi à l'abonnement
    (par défaut d'après la langue : anglais ⇒ États-Unis) et modifiable dans le compte (`profiles.market`). Chaînes,
    produits, candidates et abonnements portent leur marché (migration 0007, `market text default 'FR'` : tout
    l'existant reste français). Chaque page lit le catalogue du marché de l'abonné (`getCatalog(market)`, cache par
    marché) : jamais de mélange. Un même ASIN est deux produits (`us:` devant la clé américaine, clés françaises
    inchangées).
52. **Relevés et budgets séparés** : un passage Apify par marché et par jour (`geo` FR / US, langue fr / en), budgets
    `APIFY_DAILY_BUDGET_USD_FR` et `APIFY_DAILY_BUDGET_USD_US` (1 $ chacun ; `APIFY_DAILY_BUDGET_USD` reste lu pour la
    France), réserve de l'espion prise sur le budget du marché de la chaîne. Registre des coûts par marché (clés
    françaises inchangées, suffixe `:US`) ; **plafond mensuel commun** `COST_MONTHLY_LIMIT_USD` (30 $, FR + US cumulés) :
    au-delà, plus aucun appel payant dans aucun des deux pays.
53. **Nexscope par marché** : domaine `fr` pour amazon.fr, `us` pour amazon.com ; mêmes règles d'économie (produits
    ouverts ou enregistrés + top 50 jamais enrichis, mise à jour mensuelle du top 30, lots de 5) ; plafond de crédits
    par jour séparé (`NEXSCOPE_DAILY_CREDITS_FR` / `_US`, 300 par défaut, réglables dans `/admin`).
54. **Découverte américaine** : recherches YouTube en anglais (`regionCode=US`, `relevanceLanguage=en`) : d'abord
    « amazon finds », « amazon must haves », « product review », « best air fryer », « tech gadgets », puis les niches
    en anglais. 4 recherches par jour pour les États-Unis (6 pour la France) sur le même quota YouTube. Chaînes
    américaines ou sans pays, 500 abonnés au moins, **100 candidates américaines au plus** ; toujours validées par l'admin
    avant tout relevé payant.
55. **Offres en dollars** : 29 $/mois (`tagtout_monthly_usd`) et fondateur 17 $/mois (`founder_monthly_usd`), 100
    ventes au plus **par pays** (`countPlanSales(plan, market)`). `npm run whop:setup` crée les quatre offres sans
    doublon ; le marché part dans les métadonnées du paiement et revient par le webhook (sinon : offre, puis montant et
    devise).
56. **Langue** : français ou anglais, sans changer d'adresse. Ordre : cookie `tagtout_lang` (sélecteur, un an), sinon
    langue enregistrée dans le compte, sinon `Accept-Language` (français ⇒ fr, anglais ou autre langue ⇒ en, rien ⇒ fr).
    Dictionnaires typés `lib/i18n/messages/fr.ts` et `en.ts` (mêmes clés, vérifié par un test), formats de nombres,
    dates et prix selon la langue (`formatters(locale)`). E-mail d'alerte dans la langue de l'abonné. L'admin reste en
    français (usage interne). Pages légales en anglais : traduction de courtoisie, le français fait foi.
57. **Admin comparé** : tableau France / États-Unis / Total (inscriptions sur 30 jours et en tout, abonnés payants,
    fondateurs, chaînes surveillées, coûts Apify et Nexscope du mois), puis onglets par pays pour les réglages, ajouts
    de chaînes et candidates.

## Design : celui de Tracktout en rouge, blanc et noir (30 novembre 2026)

58. **Même structure que Tracktout** : barre latérale repliée à 64 px d'icônes, dépliée à 256 px au survol par-dessus le
    contenu, en-tête et tiroir + barre du bas sur téléphone ; `PageHeader` à étiquette de section, cartes bordées
    `rounded-2xl` sans ombre, tableaux à en-têtes en petites capitales, boutons arrondis 12 px (principal avec flèche
    qui glisse, halo au survol), police Sora, chiffres tabulaires. Accueil : pastille d'annonce, grand titre serré avec
    la fin en italique, fenêtre d'appli d'exemple (« Données d'exemple »), bandeau de faits vrais, blocs, prix, appel
    final.
59. **Couleurs** : rouge `#E60000` (boutons, liens, éléments actifs, courbes ; 4,8:1 sur blanc, AA), rouge foncé
    `#B8000D` pour le texte sur fond rouge pâle, blanc pour les fonds et cartes, noir `#0F0F0F` pour les textes, titres,
    étiquettes, badges forts et bandeaux, gris neutres pour les bordures et textes secondaires, vert `#0E7A43` et orange
    `#B45309` discrets pour les statuts. Menu : fond blanc, icônes et textes noirs, élément actif en rouge. Tokens dans
    `app/globals.css` et `tailwind.config.ts`.
60. **Logo** : étiquette de prix rouge à œillet blanc + « Tag » noir et « tout » rouge. Aucun logo ni bouton lecture
    de YouTube (la vignette d'une vidéo sans image affiche une icône neutre).

## Gain estimé, revenus directs / indirects, catégories sensibles (30 novembre 2026)

61. **Gain estimé par vente** (`lib/commission.ts`) = prix × taux de commission de la catégorie Tagtout du produit,
    par pays (Amazon.fr pour la France, Amazon.com pour les États-Unis). Taux en pour cent, réglage
    `commission:taux` (suffixe `:US`), modifiables dans l'admin par catégorie, bornés de 0 à 50 %, bouton « Revenir aux
    taux de départ ». Départ États-Unis : barème standard Amazon Associates ; départ France : valeurs prudentes à
    vérifier sur le barème de Partenaires Amazon (page inaccessible depuis le conteneur). Affiché « ≈ » dans la liste
    (colonne et carte téléphone), sur la fiche (avec le taux et la catégorie) et en tri « Gain estimé par vente »
    (produits sans prix à la fin), toujours avec « estimation, le taux réel s'affiche dans YouTube Studio ». Sans prix :
    « n.c. » dans le tableau, rien sur la fiche. Aucun appel payant.
62. **Catégories des titres anglais** : règles anglaises (`RULES_EN`) essayées après les françaises, rayons
    d'Amazon.com reconnus ; sans elles, presque tous les produits américains tomberaient dans « Autre » et prendraient
    le même taux.
63. **Revenus directs / indirects** (migration 0008, `user_earnings.kind`, `direct` par défaut) : choix dans le
    formulaire, colonne « type » du CSV (« indirect », « autre produit », « other »… ⇒ indirect ; vide ou autre valeur ⇒
    direct), cartes Total / Directs / Indirects et colonne Type. Pas de déduction automatique depuis les tags (le
    catalogue peut être incomplet : on n'invente pas). Si la migration 0008 n'est pas encore lancée, une saisie directe
    est enregistrée sans le type au lieu d'échouer.
64. **Catégories sensibles** (`lib/sensitive.ts`) : santé, compléments alimentaires, nicotine, finance, médicaments ;
    mots-clés français et anglais cherchés dans le titre et le rayon Amazon (mots entiers, pluriel en « s » compris) ;
    le nom d'une ligne compte comme mot-clé et, s'il est celui d'une catégorie Tagtout (« Santé »), tous ses produits
    sont signalés. Liste commune aux deux pays, modifiable dans l'admin (« Nom : mot, mot » par ligne, réglage
    `categories_sensibles`). Badge « Catégorie sensible » (liste, fiche, enregistrés) et, sur la fiche, rappel :
    « Pense à la mention publicité / collaboration commerciale (loi du 9 juin 2023) » pour la France, rappel des règles
    de la FTC pour les États-Unis.
65. **Vignette vidéo de secours** : icône neutre (pellicule) sur fond gris, plus de triangle « lecture » sur fond noir.

## Barème officiel Amazon.fr et promotion interdite en France (30 novembre 2026)

66. **Barème officiel de Partenaires Amazon** comme taux de départ en France (remplace les valeurs prudentes de la
    décision 61) : Mode 6 % ; Cuisine, Maison, Bricolage 5 % ; Beauté, Santé (soins personnels), Sport 4 % ; High-tech
    2,5 % (électronique mobile et grand public) ; Jardin, Enfants, Animaux, Auto, Autre 3 % (« toutes les autres
    catégories »). Les lignes du barème plus fines que les catégories Tagtout deviennent des **rayons particuliers**
    (`SPECIAL_RATES`), reconnus dans le rayon Amazon ou le titre et prioritaires sur la catégorie : cartes cadeaux 0 %,
    consoles et jeux vidéo 1 %, épicerie 1 %, gros électroménager 2,5 %, Kindle, livres, musique, handmade, bijoux
    5 %, luxe 6 %, bagages 4 %, informatique 3 %. Mots choisis pour éviter les faux amis (« livré » n'est pas un livre,
    une « console d'entrée » est un meuble, un « collier pour chien » reste en Animaux). Mêmes lignes aux États-Unis
    avec le barème Amazon Associates. La fiche indique la ligne appliquée (« ≈ 1 % de commission (consoles et jeux
    vidéo) »). Mention « estimation, le taux réel s'affiche dans YouTube Studio » gardée.
67. **Réglage des taux** : seulement les écarts au barème de départ (`commission:bareme`, suffixe `:US`), pour qu'un
    barème de départ corrigé s'applique tout seul ; « Revenir aux taux de départ » n'en garde aucun. Nouveau nom de
    réglage : l'ancien (`commission:taux`) gardait toute la table, anciens taux compris, et n'est plus lu.
68. **Promotion interdite en France** (`DEFAULT_PROHIBITED_FR_RULES`, réglage `promotion_interdite_fr`, même format que
    les catégories sensibles, modifiable dans l'admin) : produits à la nicotine (cigarettes électroniques, e-liquides,
    sachets de nicotine, snus, tabac à chauffer…). Badge rouge plein « Promotion interdite en France » + « La loi du
    9 juin 2023 interdit aux influenceurs de promouvoir ces produits. » (fiche, espion, concurrents, enregistrés : le
    produit reste visible) ; exclus des produits gagnants français, donc de leur tri par gain estimé, avec une ligne
    « N produits masqués » sous le tableau, et du top enrichi par Nexscope (pas de crédits dépensés pour eux). Badge
    rouge prioritaire : pas de badge « Catégorie sensible » en plus ; pas de gain estimé sur la fiche (rien qui pousse à
    le promouvoir). Aux États-Unis : aucune exclusion, seulement le
    rappel FTC de la catégorie sensible « Nicotine ». Pas de « cigarette » ni de « tabac » seuls dans la liste
    (chargeurs allume-cigarette, parfums « tabac »).

## Projet Supabase propre à Tagtout, forfait gratuit (30 novembre 2026)

69. **Nouvelles clés Supabase** : `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`, publique : serveur,
    middleware Edge) et `SUPABASE_SECRET_KEY` (`sb_secret_…`, serveur seulement, `SupabaseRepo`) ; les anciens noms
    `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` restent lus si les nouveaux sont vides. supabase-js
    les accepte telles quelles. Les sessions sont déjà vérifiées par `auth.getClaims()`, qui lit seul les clés publiques
    du projet (JWKS) : aucune variable pour l'adresse JWKS. Le mot de passe de la base n'est utilisé nulle part dans
    l'appli.
70. **Historique de vues limité à 90 jours** (`DAILY_VIEWS_RETENTION_DAYS`, 35 au moins) : `daily_views` (une ligne par
    vidéo et par jour) est la seule table qui grossit sans fin ; ses lignes plus anciennes sont supprimées une fois par
    jour par la tâche planifiée (`dailyMaintenance`). Le total des vues (`videos.views`) reste ; les vues gagnées
    (31 jours lus) et la courbe d'apparition (90 jours) n'ont pas besoin de plus. Le « début du suivi » avance avec
    (aucun effet : le classement est complet au-delà de 30 jours).
71. **Taille de la base dans l'admin** : fonction SQL `tagtout_database_size()` (migration 0009, `security definer`,
    exécutable par la clé serveur seulement) : `pg_database_size` + 8 tables les plus lourdes. Barre sur 500 Mo
    (`DB_SIZE_LIMIT_MB`), alerte rouge au-delà de 400 Mo (`DB_SIZE_ALERT_MB`). Sans la migration : « Taille pas encore
    lisible ». En local : taille du fichier JSON. La migration 0009 redonne aussi tous les droits de la clé serveur sur
    les tables de `public` (les nouveaux projets ne les accordent plus toujours d'office).

## Connexion par e-mail et mot de passe (30 novembre 2026)

72. **E-mail + mot de passe** à la place du lien magique (décision 13 remplacée) : `/inscription` (e-mail, mot de passe,
    confirmation), `/connexion` (e-mail, mot de passe), 8 caractères au moins, 72 octets au plus (limite de bcrypt chez
    Supabase), règle commune `checkPassword` (`lib/auth/password.ts`) vérifiée côté serveur, réglée aussi chez Supabase
    (`password_min_length`). Server actions `signIn`, `signUp`, `requestPasswordReset`, `updatePassword`
    (`app/connexion/actions.ts`) ; messages d'erreur de Supabase traduits par leur code, jamais affichés bruts. Après
    l'inscription : `/abonnement` ; après la connexion : la page demandée (`suite`), sinon `/app`. Les boutons
    « Commencer » de l'accueil mènent à `/inscription`.
73. **Pas de confirmation d'e-mail** (`mailer_autoconfirm`, réglé par l'API de gestion) : le compte est actif et connecté
    tout de suite. Si Supabase redemandait une confirmation (pas de session au retour de `signUp`), l'inscription le
    dit au lieu de faire croire à une connexion. Adresse déjà inscrite : message « connecte-toi ou Mot de passe oublié ».
74. **Mot de passe oublié** : `resetPasswordForEmail` avec retour vers `<adresse publique>/auth/callback?suite=
    /nouveau-mot-de-passe` (`NEXT_PUBLIC_SITE_URL`, sinon `URL` de Netlify, jamais localhost en ligne ; sinon l'adresse
    de la requête), adresse autorisée par « Redirect URLs » (`https://monumental-lebkuchen-41c99c.netlify.app/**`) et
    Site URL réglée sur Netlify. Même réponse que le compte existe ou non. Le lien (PKCE) s'ouvre dans le navigateur de
    la demande ; `/auth/callback` ouvre la session, `/nouveau-mot-de-passe` enregistre le nouveau mot de passe (aussi
    dans Mon compte). Le modèle d'e-mail de Supabase n'est modifiable qu'avec un SMTP personnel sur le forfait gratuit ;
    l'envoi intégré ne sert que les membres de l'organisation Supabase (2 e-mails par heure) : brancher Resend en SMTP
    avant l'ouverture. Mode local : comptes et empreintes scrypt dans la base JSON, comptes de démo du seed avec le mot
    de passe `tagtout-local`, lien de réinitialisation affiché à l'écran.

## Offres Créateur, Pro et Marque (1er décembre 2026)

75. **Trois niveaux** (`lib/plans.ts`, `lib/entitlements.ts`) : Créateur (`tagtout`, identifiant gardé pour les abonnements
    existants, et `fondateur`), Pro (`pro`), Marque (`marque`). Droits vérifiés côté serveur par `viewer.tier` et
    `viewer.limits` (pages, actions, export, résumé quotidien). Plusieurs abonnements : le plus haut niveau l'emporte.
    Admin = Marque ; accès offert = Pro. Un abonné peut prendre une offre supérieure depuis `/abonnement` (seules les
    offres au-dessus de la sienne y sont proposées). Migration 0010 : nouvelles valeurs de plan, tables `ai_scripts`,
    `brand_trackers`, `creator_lists`, `creator_list_items` (RLS sans règle : serveur seulement).
76. **Scripts Short par IA** (`lib/ai/scripts.ts`, offre Pro, 30 par mois) : SDK officiel `@anthropic-ai/sdk`, modèle
    `claude-opus-5-5` (`ANTHROPIC_MODEL`), effort `medium`, sortie JSON validée par Zod (`betaZodOutputFormat`), repli
    serveur en cas de refus (`fallbacks: 'default'`). Données envoyées : produit (titre, marchand, prix, catégorie, note)
    et titres des vidéos qui le taguent, les plus vues d'abord (les descriptions des vidéos ne sont pas relevées). La
    mention « Publicité » (France) ou « #ad » (États-Unis) est imposée en tête de description et rajoutée si l'IA l'oublie.
    Aucun script pour un produit à la promotion interdite en France. Sans clé : script d'exemple signalé en local,
    indisponible en ligne. Quota compté depuis le 1er du mois (heure de Paris).
77. **Produits qui décollent** (`lib/trending.ts`, offre Pro) : 3 créateurs atteints alors qu'il y en avait moins 48 h
    avant, ou vues des mêmes vidéos doublées en 48 h (relevés de vues de l'API YouTube, 1 000 vues au moins avant).
    Calcul une fois par jour et par pays (`decolle:<pays>:<jour>`), 10 produits au plus, un produit signalé une fois par
    semaine, envoyé dans le résumé e-mail du jour (toujours un seul e-mail par jour).
78. **Radar marque** (`lib/brand-radar.ts`, offre Marque) : la marque et 5 concurrents au plus par pays, reconnus par ASIN
    (ou lien `/dp/…`) et mots-clés (mots entiers du titre). Produits, créateurs, vidéos, vues 7 et 30 jours, nouveaux
    créateurs sur 30 jours ; alerte dans le résumé du jour quand un créateur tague pour la première fois un produit suivi
    (depuis le résumé précédent, 24 h pour le premier).
79. **Recherche de créateurs** (`lib/creators.ts`, offre Marque) : chaînes de la base qui taguent des produits ; filtres
    niche (déduite des produits et titres), pays de la chaîne, vues moyennes des vidéos avec produits, produits tagués,
    marchand, progression ; fiche créateur, listes, export CSV. Liens publics des chaînes seulement, aucune adresse e-mail.
80. **Export CSV** (`/api/export/<liste>`, `lib/csv-export.ts`) : Pro et Marque pour produits gagnants (filtres de
    l'adresse), enregistrés, concurrents ; Marque pour créateurs, listes et radar. Point-virgule en français, virgule en
    anglais, BOM UTF-8, cellules commençant par = + - @ neutralisées (injection de formules).
81. **Espion** : limite par niveau (3 analyses par jour en Créateur, 10 en Pro et Marque) ; le budget Apify quotidien de
    l'espion ne change pas (aucune dépense en plus : au-delà du budget, les analyses attendent le lendemain).

## Accueil façon Tracktout (1er décembre 2026)

82. **Accueil repris de Tracktout** (`components/landing/`, `components/public/`) : constellation animée et titre mot par
    mot (`HeroIntro`, Motion), vidéo posée par-dessus 6 rangées de cartes produits qui défilent (`VslShowcase`, mêmes
    gabarits et seuils CSS que Tracktout), bandeau de chiffres qui comptent, vitrine à onglets avec fenêtres d'appli
    animées (`FeaturesSection`, `Showcase`, `DemoWindow`, 11 écrans), offres, FAQ. Couleurs de Tagtout (rouge, blanc,
    noir), dépendance `motion` ajoutée (même version que Tracktout). Chiffres du bandeau tirés du code (`LIMITS`,
    `MAX_COMPETITORS`, nombre de marchés), aucun chiffre d'usage.
83. **Cartes qui défilent** (`lib/landing-cards.ts`, cache d'une heure par marché) : vrais produits Tagtout du marché
    (classés par vues sur 7 jours, top 5 retiré comme sur Tracktout, photo d'un domaine autorisé qui répond, sans
    promotion interdite en France, catégories mélangées) dès qu'il y en a 18 ; sinon les 36 photos des cartes de secours
    de Tracktout, téléchargées une fois et rangées dans `public/landing/produits/` (WebP 192 px, 229 Ko au total), en
    cartes d'illustration sans aucun chiffre et signalées sous la section. Données d'exemple jamais prises pour réelles.
84. **Deux parcours** (`lib/landing/parcours.ts`, `components/landing/parcours.tsx`) : « Je suis créateur · Je suis une
    marque » en haut du héros ; toute la page suit (titre, bénéfices, vidéo, chiffres, vitrine, FAQ, boutons). Choix :
    `?espace=` puis la mémoire de l'appareil (`tagtout_parcours`), sinon créateur. `/marques` = la même page ouverte sur le
    parcours Marque (sa propre balise de titre). Lien « Fonctionnalités » du menu du site vers `#comment`.
85. **Espace vidéo** (`components/public/vsl-player.tsx`) : une vidéo par parcours, lecture au clic avec le son. Tant
    qu'aucun fichier n'est fourni (`VSL_FILES` à `null`), le cadre est réservé (logo, titre, « Vidéo bientôt disponible »),
    sans bouton de lecture. Ajouter une vidéo : `public/videos/tagtout-<parcours>.mp4` + miniature, chemins dans
    `VSL_FILES`, changer `VSL_VERSION`.

## Accueil 100 % créateurs, page Marques séparée (1er décembre 2026)

86. **Plus de bascule Créateur / Marque** (remplace la 84) : `/` est 100 % créateurs (vidéo, chiffres, vitrine, offres
    Créateur et Pro, FAQ créateurs) ; `/marques` reprend la même structure pour les marques (offre Marque seule).
    `LandingPage({ audience })`, `?espace=marque` sur l'accueil redirige vers `/marques`. Lien « Pour les marques » dans
    le pied de page (et « Marques » dans le menu du site).
87. **Logo YouTube Shopping dans le titre de l'accueil** (demande du 1er décembre) : « Automatise ton business » +
    logo, puis « de A à Z. » en rouge. Fichier fourni, fond gris retiré (« couleur vers transparence », bruit JPEG
    effacé), PNG transparent 1025 × 164 dans `public/logos/youtube-shopping/youtube-shopping.png`, `alt="YouTube
    Shopping"`. Calé sur le texte : capitales du logo à 0,7 em (celles de Sora), ligne de base du logo sur celle du
    titre (`HeroIntro`, prop `logo`). Sur téléphone, il passe seul sur sa ligne, à la hauteur du texte. Le logo de Tagtout
    reste l'étiquette de prix : le logo YouTube Shopping n'apparaît qu'ici, avec la mention du pied de page.
88. **Mention du pied de page** : « Tagtout n'est pas affilié à YouTube ni à Google. YouTube et YouTube Shopping sont des
    marques de Google LLC. » (+ « Aucune promesse de gains, aucun cookie publicitaire. »), en français et en anglais.

## Anciennes vidéos et calculateur de commission (13 décembre 2026)

89. **« Monétise tes anciennes vidéos »** (offre Pro et Marque, `/app/anciennes-videos`, migration 0011) : l'abonné colle
    l'adresse de sa chaîne ; ses 50 dernières vidéos sont lues par l'API YouTube Data (chaîne, playlist des mises en ligne,
    détails avec description et mots-clés : 3 unités de quota, gratuites), jamais par Apify ni Nexscope. Table
    `video_analyses` (vidéos en JSON, description coupée à 1 000 caractères), supprimée après 8 jours par l'entretien
    quotidien. 1 nouvelle chaîne par jour (heure de Paris, `viewer.limits.oldVideosPerDay`) ; rouvrir une chaîne déjà
    analysée dans les 7 jours ne compte pas ; une chaîne analysée par un autre abonné depuis moins de 7 jours est reprise
    sans appel à YouTube (données publiques). Sans clé YouTube : vidéos d'exemple en local (signalées), indisponible en ligne.
90. **Produits proposés** (`lib/old-videos.ts`, pur, testé) : mots-clés du titre (poids 3), des mots-clés YouTube (2) et du
    début de la description (1), sans mots vides ni mots trop courants des titres YouTube (« test », « avis »…), pluriels
    simples retirés. Un produit correspond s'il partage un mot rare (≤ 15 % des produits proposables) du titre ou des
    mots-clés de la vidéo, ou deux mots rares de la description. Seuls les produits tagués par au moins un autre créateur,
    jamais ceux déjà tagués sur la vidéo ni ceux à la promotion interdite en France. Tri : vues totales des vidéos des
    autres créateurs qui les taguent, puis pertinence ; 3 par vidéo, avec le gain estimé par vente et les mots communs.
91. **Calculateur de commission** sur la fiche produit (remplace la tuile « Gain estimé ») : prix × taux du barème (catégorie
    ou rayon particulier) = ≈ X par vente, caché sans prix ou si la promotion est interdite. Mention partout : « estimation,
    le taux réel dépend du marchand » (remplace « le taux réel s'affiche dans YouTube Studio »). Barème inchangé : il suit
    déjà 6 / 5 / 4 / 2,5 / 1 / 3 % (et les rayons particuliers du barème officiel, `DECISIONS.md` 66-67).

## Scripts IA sur OpenAI (13 décembre 2026)

92. **OpenAI à la place d'Anthropic** pour les scripts Short (remplace le fournisseur de la décision 76 ; le reste de la
    76 est gardé : 30 par mois en Pro, mention publicité imposée, aucun script pour un produit interdit en France).
    SDK officiel `openai` (Responses API, `responses.parse` + `zodTextFormat` : JSON strict tiré du schéma Zod),
    `store: false`, raisonnement `low` (`OPENAI_REASONING_EFFORT`). Modèle `OPENAI_MODEL`, par défaut `gpt-6-luna` :
    le moins cher des modèles en service qui gèrent les sorties structurées (0,10 $ / 0,50 $ par million de jetons), au
    français correct et au tutoiement ; comparaison mesurée par Tracktout (ses décisions 115-116 : environ 0,002 $ par
    génération, `gpt-5.5` environ 55 fois plus cher pour un ton plus spontané, pas un meilleur français).
    `ANTHROPIC_API_KEY` et le SDK Anthropic retirés du code et de la doc.
93. **Plafond OpenAI** (`lib/costs.ts`) : coût réel de chaque appel = jetons facturés (raisonnement compris) × prix du
    modèle (table `OPENAI_PRICES`, modèle inconnu : `OPENAI_PRICE_*_PER_MTOK`, sinon le prix le plus haut), inscrit par
    jour et par mois (Paris), même si le script est refusé ou incomplet. Admin : aujourd'hui, mois, projection, alerte
    quand la projection dépasse `OPENAI_MONTHLY_BUDGET_USD` (10 $) ; plafond atteint = plus aucun appel jusqu'au 1er,
    message « en pause » à l'abonné. Plafond à part de celui d'Apify et Nexscope (30 $).
