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
