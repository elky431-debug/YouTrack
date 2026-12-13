# Mettre Tagtout en production

Guide pas à pas, dans l'ordre. Compte une demi-journée. Les intitulés des écrans de Supabase, Whop et Netlify peuvent
changer légèrement d'une version à l'autre : l'emplacement indiqué reste le bon point de départ.

Ce qu'il te faut avant de commencer : un compte GitHub (dépôt `elky431-debug/YouTrack`), Supabase, Whop, Netlify,
Apify, Nexscope, Google Cloud (clé YouTube Data déjà créée), un fournisseur d'e-mails (Resend conseillé) et ton nom de
domaine.

---

## 0. Le code à déployer

Tout est sur la branche `claude/tagtout-youtube-shopping-1yc0bc`. Deux possibilités :

- **conseillé** : sur GitHub, ouvre une pull request de cette branche vers `main` et fusionne-la ; Netlify déploiera `main` ;
- ou bien : dans Netlify (étape 3), choisis cette branche comme branche de production.

---

## 1. Supabase (base de données et connexion)

Projet dédié à Tagtout, séparé de Tracktout, sur le forfait gratuit (500 Mo). Il utilise les **nouvelles clés** de
Supabase : une clé « publishable » (`sb_publishable_…`, publique) et une clé « secret » (`sb_secret_…`, serveur
seulement), à la place des anciennes clés `anon` et `service_role`. Le code lit les deux (les anciens noms restent
acceptés si les nouveaux sont vides).

1. **Créer le projet** : supabase.com › New project. Région : **Europe**, de préférence Paris (`eu-west-3`) ou
   Francfort. Note le mot de passe de la base dans ton gestionnaire de mots de passe : **Tagtout ne s'en sert pas**
   (ni dans `.env.local`, ni sur Netlify) ; il ne sert qu'aux connexions directes à Postgres (sauvegarde, outil SQL).
2. **Vérifier l'API de données** : Project Settings (roue dentée en bas à gauche) › **Data API** : « Enable Data API »
   doit être activé et le schéma `public` dans « Exposed schemas ». Tagtout lit et écrit toutes ses données par là.
3. **Créer les tables** : lance les fichiers de `supabase/migrations/` **dans l'ordre**, un par un (voir « Lancer une
   migration » juste en dessous) :
   1. `0001_init.sql` (comptes, abonnements, chaînes, vidéos, produits, vues, gains)
   2. `0002_amazon_enrichment.sql` (prix, note et classement Amazon)
   3. `0003_app_settings.sql` (réglages de l'admin)
   4. `0004_cost_control.sql` (file des vidéos, renonciation au droit de rétractation)
   5. `0005_competitors.sql` (Mes concurrents, chaînes candidates)
   6. `0006_email_alerts.sql` (alertes e-mail des concurrents)
   7. `0007_markets.sql` (France / États-Unis : pays des chaînes, produits, abonnements, pays et langue des abonnés)
   8. `0008_earning_kind.sql` (Mes gains : revenus directs ou indirects)
   9. `0009_database_size.sql` (taille de la base dans l'admin, droits de la clé serveur)
   10. `0010_offres_pro_marque.sql` (offres Pro et Marque : scripts IA, radar marque, listes de créateurs)
   11. `0011_anciennes_videos.sql` (offre Pro : « Monétise tes anciennes vidéos », analyses gardées 7 jours)

   Chaque fichier peut être relancé sans risque : il ne recrée pas ce qui existe et ne supprime rien.

   **Lancer une migration, clic par clic**
   1. Sur GitHub, ouvre le fichier, par exemple https://github.com/elky431-debug/YouTrack/blob/claude/tagtout-youtube-shopping-1yc0bc/supabase/migrations/0001_init.sql
      (pour le suivant, remplace seulement la fin de l'adresse par le nom du fichier : `0002_amazon_enrichment.sql`, etc.).
   2. En haut à droite du contenu du fichier, clique sur l'icône **Copy raw file** (deux carrés superposés) : tout le
      fichier est copié.
   3. Dans un autre onglet, va sur supabase.com › **Dashboard** › clique sur le projet **Tagtout** (vérifie bien le nom
      en haut à gauche : pas celui de Tracktout).
   4. Dans la barre de gauche, clique sur **SQL Editor** (icône `>_`).
   5. En haut à gauche, clique sur **+** puis **Create a new snippet** (ou « New query » selon la version).
   6. Clique dans la grande zone de texte, colle (Ctrl+V, ou Cmd+V sur Mac).
   7. Clique sur **Run** en bas à droite (ou Ctrl+Entrée / Cmd+Entrée).
   8. En bas, le résultat doit afficher **Success. No rows returned**. Si Supabase demande une confirmation
      (« destructive operation » ou « Run this query »), clique sur **Run this query** : ces fichiers ne suppriment rien.
   9. Recommence de l'étape 1 avec le fichier suivant, jusqu'à `0009_database_size.sql`.

   **Vérifier** : un dernier snippet avec cette requête. Chaque ligne doit afficher `OK` :

   ```sql
   select 'Tables (0001 à 0006)' as verification,
          case when count(*) = 20 then 'OK' else count(*) || ' tables sur 20 : relance les migrations manquantes' end as resultat
   from information_schema.tables
   where table_schema = 'public' and table_name in (
     'profiles', 'subscriptions', 'billing_events', 'channels', 'videos', 'products', 'product_tags', 'daily_views',
     'user_saved_products', 'user_earnings', 'channel_scans', 'cron_runs', 'app_settings', 'video_queue',
     'user_consents', 'user_competitor_profiles', 'user_watched_competitors', 'channel_candidates',
     'email_preferences', 'email_digests')
   union all
   select 'Pays et langue (0007)', case when count(*) = 6 then 'OK' else 'MANQUANT : relance 0007' end
   from information_schema.columns
   where table_schema = 'public'
     and ((column_name = 'market' and table_name in ('channels', 'products', 'channel_candidates', 'subscriptions', 'profiles'))
       or (column_name = 'locale' and table_name = 'profiles'))
   union all
   select 'Revenus directs / indirects (0008)', case when count(*) = 1 then 'OK' else 'MANQUANT : relance 0008' end
   from information_schema.columns
   where table_schema = 'public' and table_name = 'user_earnings' and column_name = 'kind'
   union all
   select 'Taille de la base (0009)', case when count(*) = 1 then 'OK' else 'MANQUANT : relance 0009' end
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'tagtout_database_size'
   union all
   select 'Droits de la clé serveur', case when has_table_privilege('service_role', 'public.products', 'select, insert, update, delete') then 'OK' else 'MANQUANT : relance 0009' end
   union all
   select 'Taille actuelle', pg_size_pretty(pg_database_size(current_database()));
   ```

   Erreur « relation "public.profiles" does not exist » : la `0001` n'a pas été lancée, commence par elle.
4. **Connexion par e-mail et mot de passe** (réglée le 30 novembre par l'API de gestion de Supabase) :
   Authentication › Sign In / Providers › Email : activé, **Confirm email désactivé** (le compte est actif tout de suite
   après l'inscription), longueur minimale du mot de passe : **8**. Inscription sur `/inscription`, connexion sur
   `/connexion`, « Mot de passe oublié ? » sur `/mot-de-passe-oublie`, nouveau mot de passe sur `/nouveau-mot-de-passe`
   et dans Mon compte.
5. **Adresses de retour** : Authentication › URL Configuration
   - Site URL : `https://monumental-lebkuchen-41c99c.netlify.app` (ton domaine quand il sera branché)
   - Redirect URLs : `https://monumental-lebkuchen-41c99c.netlify.app/**` (ajoute `https://ton-domaine.fr/**` plus tard)
   Le lien de l'e-mail « mot de passe oublié » renvoie vers `<adresse du site>/auth/callback`, jamais vers localhost.
6. **Envoi des e-mails (indispensable avant d'ouvrir)** : l'envoi intégré de Supabase n'envoie qu'aux membres de ton
   organisation Supabase, 2 e-mails par heure au plus, et ne permet pas de modifier les modèles d'e-mail sur le forfait
   gratuit. Pour que « Mot de passe oublié » marche pour tes clients : Project Settings › Authentication › SMTP Settings ›
   Enable custom SMTP. Avec Resend : hôte `smtp.resend.com`, port `465`, utilisateur `resend`, mot de passe = une clé
   API Resend, expéditeur `connexion@ton-domaine.fr` (le domaine doit être vérifié chez Resend, étape 2 bis).
7. **Modèle de l'e-mail** (une fois le SMTP branché) : Authentication › Emails › Reset Password. Exemple en français :
   - Objet : `Tagtout : choisis un nouveau mot de passe`
   - Corps : `Clique ici pour choisir un nouveau mot de passe : <a href="{{ .ConfirmationURL }}">nouveau mot de passe</a>. Le lien est valable une heure ; ouvre-le dans le navigateur où tu as fait la demande.`
8. **Clés** : Project Settings › **API Keys** (onglet des nouvelles clés, pas « Legacy API Keys »). Recopie :
   - l'adresse du projet (`https://<id>.supabase.co`, aussi dans Project Settings › Data API) → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable key** (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publique : prévue pour être vue)
   - **Secret keys** › la clé `default` › icône en forme d'œil pour l'afficher, puis copier (`sb_secret_…`) →
     `SUPABASE_SECRET_KEY` : **secrète**, seulement dans `.env.local` (jamais commité) et sur Netlify, jamais dans le
     navigateur ni dans GitHub. Supabase refuse d'ailleurs une clé secrète utilisée depuis un navigateur.
   - L'adresse JWKS (`…/auth/v1/.well-known/jwks.json`) n'est à mettre nulle part : la bibliothèque Supabase la lit
     toute seule pour vérifier les sessions.

   Dans `.env.local` (pour lancer l'appli sur ton ordinateur avec la vraie base), trois lignes :

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<id>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
   SUPABASE_SECRET_KEY=sb_secret_…
   ```
9. **Ton compte admin** (après ta première connexion sur le site, étape 3) : SQL Editor, remplace l'adresse puis exécute :

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'
   where email = 'ton-adresse@exemple.fr';
   ```

   Puis déconnecte-toi et reconnecte-toi. Ton adresse doit aussi être dans `ADMIN_EMAILS`.
10. **Forfait gratuit (500 Mo)** : l'historique de vues quotidien de plus de 90 jours est supprimé chaque jour (le total
    des vues de chaque vidéo est gardé). La taille de la base s'affiche en haut de `/admin`, avec une alerte au-delà de
    400 Mo.

---

## 2. Whop (paiement, offres, affiliation)

1. **Compte vendeur** : whop.com › crée ton entreprise (« Tagtout »), renseigne tes informations de micro-entrepreneur et
   ton compte bancaire pour les virements (Whop › Settings › Payouts).
2. **Clé API** : Developer › API keys › crée une clé d'entreprise avec les droits sur les produits, les offres (plans /
   variants), les paiements (checkout configurations), les abonnements (memberships) et les webhooks. Elle va dans
   `WHOP_API_KEY`.
3. **Créer le produit, les deux offres et le webhook** (depuis ton ordinateur, dans le dossier du projet, avec
   `WHOP_API_KEY` dans `.env.local`) :

   ```bash
   npm run whop:setup -- --webhook=https://ton-domaine.fr
   ```

   Il crée, sans doublon, et met à jour le prix et le nom d'une offre existante :
   - le produit « Tagtout » ;
   - France, en euros : `tagtout_mensuel` (Créateur, 34,99 €/mois), `fondateur_mensuel` (14,90 €/mois),
     `pro_mensuel` (Pro, 57,99 €/mois), `marque_mensuel` (Marque, 149 €/mois) ;
   - États-Unis, en dollars : `tagtout_monthly_usd` (Creator, 39,99 $/mois), `founder_monthly_usd` (17 $/mois),
     `pro_monthly_usd` (Pro, 64,99 $/mois), `brand_monthly_usd` (Brand, 169 $/mois) ;
   - le webhook `https://ton-domaine.fr/api/whop/webhook` (événements d'abonnement).

   Un changement de prix vaut pour les nouveaux paiements ; si Whop refuse la mise à jour d'une offre existante, le
   script l'indique et il suffit de changer le prix dans le tableau de bord Whop (Products › Tagtout › l'offre).

   Recopie le secret du webhook (Developer › Webhooks › le webhook › secret `ws_…`) dans `WHOP_WEBHOOK_SECRET`.
   Tant que le domaine n'est pas branché, tu peux mettre l'adresse `https://<ton-site>.netlify.app`, puis relancer la
   commande avec le domaine à l'étape 4.
4. **Limiter les offres fondateur à 100 ventes chacune** : dans Whop, ouvre l'offre « Offre fondateur » (euros) puis
   « Founder offer » (dollars) et règle pour chacune la limite de quantité / stock à **100**. Tagtout vérifie aussi de
   son côté, pays par pays : au-delà de 100 ventes (abonnements résiliés compris), le bouton affiche « Complet » et le
   paiement est refusé.
5. **Affiliation 30 % récurrente** : Whop › Affiliates (programme d'affiliation) › active-le pour le produit Tagtout, avec
   une commission de **30 %** appliquée **à chaque paiement récurrent** (et pas seulement au premier), sur les deux offres.
   Invite ensuite Freudix, Ophely Lacla et Rom comme affiliés : chacun reçoit son lien.
6. **Accès gratuit des formateurs** : mets leurs adresses e-mail dans `FREE_ACCESS_EMAILS` (séparées par des virgules).
   Ils se connectent avec ces adresses et ont tout l'accès, sans payer.
7. **Test avant l'ouverture** : crée dans Whop un code promo à 100 % (usage unique), abonne-toi avec, et vérifie que tu
   arrives sur les produits gagnants. Puis résilie et supprime le code.

---

## 2 bis. Resend (e-mails de connexion et alertes des concurrents)

Un compte sert aux deux : l'e-mail « mot de passe oublié » (par Supabase, étape 1.6) et le résumé quotidien des concurrents (un
e-mail par jour au plus par abonné, désinscription en un clic).

1. **Compte** : resend.com › Sign up (avec l'adresse de ton entreprise).
2. **Domaine** : Domains › **Add Domain** › saisis `ton-domaine.fr` › Region : **Ireland (eu-west-1)** (données dans
   l'UE) › Add.
3. **DNS** : Resend affiche les enregistrements à créer chez ton registraire (ou dans Netlify DNS si tu l'utilises,
   étape 4) : un `MX` et un `TXT` (SPF) sur `send.ton-domaine.fr`, un `TXT` (DKIM) sur `resend._domainkey`. Ajoute
   aussi, recommandé par Gmail et Yahoo : un `TXT` sur `_dmarc` avec la valeur `v=DMARC1; p=none;`. Reviens sur Resend ›
   **Verify DNS Records** : le domaine passe en **Verified** (quelques minutes à quelques heures).
4. **Clés API** : API Keys › **Create API Key** › Name `Tagtout alertes`, Permission **Sending access**, Domain
   `ton-domaine.fr` › Add. Copie la clé `re_…` (affichée une seule fois) dans `RESEND_API_KEY` sur Netlify. Crée une
   seconde clé `Tagtout connexion` pour le SMTP de Supabase (étape 1.6) : chacune peut être révoquée sans couper l'autre.
5. **Expéditeur** : `EMAIL_FROM` = `Tagtout <alertes@ton-domaine.fr>` (n'importe quelle adresse du domaine vérifié ;
   la boîte n'a pas besoin d'exister). Pour lire les réponses, mets ton adresse de contact dans `EMAIL_REPLY_TO`.
6. **Webhook (rebonds et plaintes)** : Webhooks › **Add Webhook** › Endpoint URL
   `https://ton-domaine.fr/api/resend/webhook`, coche **email.bounced** et **email.complained** › Add. Ouvre le
   webhook, copie le **Signing Secret** `whsec_…` dans `RESEND_WEBHOOK_SECRET`. Une adresse qui rebondit ou se plaint
   ne reçoit plus d'alertes (protège la réputation du domaine).
7. **Suivi** : Domains › ton domaine › Configuration : laisse **Click Tracking** et **Open Tracking** désactivés (pas de
   pixel de suivi, conforme à la politique de confidentialité).
8. `CRON_SECRET` doit être rempli sur Netlify : il signe les liens de désinscription.

## 3. Netlify (hébergement)

1. **Créer le site** : app.netlify.com › Add new site › Import an existing project › GitHub › `YouTrack`.
   Branche : `main` (ou la branche Claude, voir l'étape 0). Le reste est lu dans `netlify.toml` : commande
   `npm run build`, dossier `.next`, Node 22.
2. **Variables d'environnement** : Site configuration › Environment variables › Add a variable. Coche « Contains secret
   values » pour les clés. À remplir :

   | Variable | Valeur |
   | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | `https://monumental-lebkuchen-41c99c.netlify.app` (sans `/` final ; ton domaine quand il sera branché) : liens des e-mails, retour du paiement Whop, lien « mot de passe oublié » |
   | `NEXT_PUBLIC_SUPABASE_URL` | adresse du projet Supabase de Tagtout, `https://<id>.supabase.co` (étape 1.8) |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé `sb_publishable_…` (étape 1.8) |
   | `SUPABASE_SECRET_KEY` | clé `sb_secret_…` (étape 1.8, secret) |
   | `ADMIN_EMAILS` | ton adresse e-mail |
   | `FREE_ACCESS_EMAILS` | adresses des formateurs |
   | `CRON_SECRET` | une longue chaîne au hasard : `openssl rand -hex 32` (secret) |
   | `APIFY_TOKEN` | console Apify › Settings › API & Integrations (secret) |
   | `APIFY_DAILY_BUDGET_USD_FR` | `1` (budget Apify par jour pour la France, espion compris) |
   | `APIFY_DAILY_BUDGET_USD_US` | `1` (budget Apify par jour pour les États-Unis, espion compris) |
   | `YOUTUBE_API_KEY` | ta clé YouTube Data (secret) : **indispensable**, c'est elle qui détecte gratuitement les nouvelles vidéos |
   | `NEXSCOPE_API_KEY` | ta clé Nexscope (secret) |
   | `NEXSCOPE_DAILY_CREDITS_FR` | `300` (amazon.fr, modifiable ensuite dans l'admin) |
   | `NEXSCOPE_DAILY_CREDITS_US` | `300` (amazon.com, modifiable ensuite dans l'admin) |
   | `COST_MONTHLY_LIMIT_USD` | `30` (au-delà, plus aucun appel Apify ni Nexscope jusqu'au mois suivant) |
   | `YOUTUBE_SEARCH_DAILY_UNITS` | `2000` (part du quota YouTube gardée pour découvrir des chaînes : 20 recherches par jour) |
   | `DAILY_VIEWS_RETENTION_DAYS` | `90` (jours d'historique de vues gardés ; facultatif) |
   | `DB_SIZE_ALERT_MB` | `400` (alerte de taille de la base dans l'admin ; facultatif) |
   | `DB_SIZE_LIMIT_MB` | `500` (forfait gratuit de Supabase ; `8192` si tu passes au forfait Pro ; facultatif) |
   | `WHOP_API_KEY` | étape 2.2 (secret) |
   | `WHOP_WEBHOOK_SECRET` | étape 2.3 (secret) |
   | `RESEND_API_KEY` | étape 2 bis.4 (secret) |
   | `EMAIL_FROM` | `Tagtout <alertes@ton-domaine.fr>` (étape 2 bis.5) |
   | `EMAIL_REPLY_TO` | ton adresse de contact (facultatif) |
   | `RESEND_WEBHOOK_SECRET` | étape 2 bis.6 (secret) |
   | `OPENAI_API_KEY` | clé de l'API OpenAI, platform.openai.com › API keys (secret) : générateur de scripts Short de l'offre Pro |
   | `OPENAI_MODEL` | facultatif : `gpt-6-luna` par défaut (le moins cher avec sorties structurées, français correct) |
   | `OPENAI_MONTHLY_BUDGET_USD` | `10` : plafond des dépenses OpenAI du mois, scripts coupés au-delà (suivi dans l'admin) |

   Les variables `NEXT_PUBLIC_…` sont lues au moment du build : après les avoir changées, relance un déploiement
   (Deploys › Trigger deploy). Ne mets **pas** les anciennes variables `NEXT_PUBLIC_SUPABASE_ANON_KEY` ni
   `SUPABASE_SERVICE_ROLE_KEY` (projet Tracktout) : supprime-les si elles existent sur ce site Netlify. Le mot de passe
   de la base n'est pas une variable de Tagtout.
3. **Déployer** : Deploys › Trigger deploy. Ouvre l'adresse `.netlify.app`, connecte-toi, puis fais l'étape 1.9 (admin).
4. **Vérifier la tâche planifiée** : Logs › Functions : `refresh-tick` doit apparaître toutes les 15 minutes. Elle lance
   le relevé du jour à 5 h (Paris), suit les analyses de l'espion et enrichit les produits Amazon.

---

## 4. Le domaine

1. Netlify › Domain management › Add a domain › `ton-domaine.fr` (ajoute aussi `www.ton-domaine.fr`).
2. Chez ton registraire (OVH, Gandi, Ionos…), au choix :
   - **le plus simple** : remplace les serveurs DNS par ceux que Netlify affiche (Netlify DNS) ;
   - **ou** garde tes DNS et ajoute : un enregistrement `A` pour `ton-domaine.fr` vers `75.2.60.5`, et un `CNAME`
     pour `www` vers `<ton-site>.netlify.app`.
3. Attends la propagation (quelques minutes à quelques heures). Netlify crée le certificat HTTPS tout seul (Domain
   management › HTTPS).
4. **E-mails** : enregistrements DNS de Resend (étape 2 bis.3 : SPF, DKIM, DMARC) ; sans eux, les liens de connexion et
   les alertes arrivent dans les indésirables. Change aussi l'adresse du webhook Resend si tu l'avais créé avec le
   `.netlify.app`.
5. **Remettre partout la bonne adresse** :
   - Netlify : `NEXT_PUBLIC_SITE_URL=https://ton-domaine.fr`, puis redéploie ;
   - Supabase : Site URL et Redirect URLs (étape 1.5) ;
   - Whop : relance `npm run whop:setup -- --webhook=https://ton-domaine.fr` et recopie le nouveau secret si un
     nouveau webhook a été créé (supprime l'ancien dans Whop).

---

## 5. Les données

Depuis ton ordinateur, dans le dossier du projet, avec dans `.env.local` les clés **de production** (Supabase,
`APIFY_TOKEN`, `NEXSCOPE_API_KEY`, `YOUTUBE_API_KEY`) : les commandes écrivent alors dans la base Supabase.

1. **Premier export** (celui du 29 novembre) :

   ```bash
   npm run import:apify -- chemin/vers/dataset_youtube-shopping-scraper_2026-11-29.json
   ```

2. **Relevé « découverte »** des 12 recherches (`data/recherches-fr.txt`, plafond 5 $) : lance, attend, garde l'export
   dans `data/apify/`, importe, ajoute chaque chaîne qui tague un produit aux chaînes surveillées, enrichit les produits
   Amazon :

   ```bash
   npm run releve:recherches
   ```

3. **Chaînes** : complète la liste dans `/admin` (« Ajouter des chaînes à surveiller ») jusqu'aux 200 premières. Chaque
   jour à 7 h, Tagtout cherche de nouvelles chaînes par mots-clés (API YouTube, gratuite) : elles arrivent dans
   « Chaînes candidates » ; clique « Surveiller » pour les faire entrer dans le relevé (payant), ou « Ignorer ».
4. **Nexscope** : règle le plafond de crédits par jour dans `/admin` (10 crédits par appel de 5 produits ; produits
   ouverts ou enregistrés et top 50, une seule fois, puis mise à jour mensuelle du top 30).
5. **Coûts** : `/admin` › « Coûts des services payants » montre Apify et Nexscope du jour et du mois, et l'estimation de
   fin de mois (alerte au-delà de 30 $).

---

## 6. Avant d'ouvrir les ventes

- [ ] Remplir tous les champs `[À COMPLÉTER]` de `/mentions-legales`, `/cgv` et `/confidentialite` (fichiers
      `app/mentions-legales/page.tsx`, `app/cgv/page.tsx`, `app/confidentialite/page.tsx`)
- [ ] Adhérer à un médiateur de la consommation (obligatoire pour vendre à des particuliers)
- [ ] Faire relire les CGV
- [ ] Tester un abonnement de bout en bout (étape 2.7)
- [ ] Vérifier la réception de l'e-mail « mot de passe oublié » sur Gmail et Outlook (après le SMTP de l'étape 1.6)
- [ ] Vérifier `/admin` : chaînes surveillées, dernier relevé, Nexscope, coûts du mois
- [ ] Vérifier sur un vrai paiement que le reçu Whop mentionne la demande d'accès immédiat (sinon l'envoyer par e-mail)
