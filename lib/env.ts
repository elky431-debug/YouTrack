/**
 * Lecture centralisée des variables d'environnement.
 * Toute fonctionnalité dont la clé manque bascule sur un mode simulé, jamais sur un plantage.
 */

function read(name: string): string {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

function positiveInt(value: string, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const env = {
  get supabaseUrl() {
    return read('NEXT_PUBLIC_SUPABASE_URL');
  },
  /** Clé publique : nouvelle clé « publishable » (sb_publishable_…), sinon ancienne clé « anon ». */
  get supabaseAnonKey() {
    return read('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') || read('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  },
  /** Clé serveur : nouvelle clé « secret » (sb_secret_…), sinon ancienne clé « service_role ». Jamais dans le navigateur. */
  get supabaseServiceKey() {
    return read('SUPABASE_SECRET_KEY') || read('SUPABASE_SERVICE_ROLE_KEY');
  },
  /** Jeton Apify (serveur seulement). Absent : données d'exemple. */
  get apifyToken() {
    return read('APIFY_TOKEN');
  },
  /**
   * Actor Apify qui lit les produits tagués des vidéos publiques. Réglable : le cahier des charges demande de tester le
   * scraper sur 10 chaînes avant de choisir (`npm run apify:test`).
   */
  get apifyActorId() {
    return (read('APIFY_ACTOR_ID') || 's-r/youtube-shopping-scraper').replace('/', '~');
  },
  /**
   * Entrée de l'actor, en JSON, si celle par défaut ne lui convient pas. Marqueurs remplacés : "{{urls}}" (tableau
   * d'adresses de chaînes), "{{startUrls}}" (tableau [{url}]), "{{max}}" (nombre de vidéos par chaîne).
   */
  get apifyInputTemplate() {
    return read('APIFY_INPUT_JSON');
  },
  /** Pays des données (le programme YouTube Shopping est ouvert en France depuis le 13 octobre 2026). */
  get apifyCountry() {
    return read('APIFY_COUNTRY') || 'FR';
  },
  /** Vidéos lues par chaîne à chaque passage (les plus récentes). */
  get apifyMaxVideosPerChannel() {
    return positiveInt(read('APIFY_MAX_VIDEOS_PER_CHANNEL'), 10);
  },
  /**
   * Budget du relevé quotidien des chaînes surveillées, en dollars (0,004 $ par produit chez s-r/youtube-shopping-scraper) :
   * il fixe le nombre de produits lus par chaîne et le plafond de chaque passage.
   */
  get apifyDailyBudgetUsd() {
    const n = Number(read('APIFY_DAILY_BUDGET_USD_FR') || read('APIFY_DAILY_BUDGET_USD'));
    return Number.isFinite(n) && n > 0 ? n : 1;
  },
  /** Budget Apify par jour et par marché (APIFY_DAILY_BUDGET_USD_FR / _US, 1 $ chacun par défaut). */
  apifyDailyBudgetUsdFor(market: 'FR' | 'US'): number {
    if (market === 'FR') return this.apifyDailyBudgetUsd;
    const n = Number(read('APIFY_DAILY_BUDGET_USD_US'));
    return Number.isFinite(n) && n > 0 ? n : 1;
  },
  /**
   * Plafond de dépense d'un passage Apify lancé sans plafond explicite (test manuel), en dollars : paramètre officiel
   * `maxTotalChargeUsd`. 1 $ par défaut. Le relevé et l'espion calculent le leur depuis le budget du jour.
   */
  get apifyMaxChargeUsd() {
    const n = Number(read('APIFY_MAX_CHARGE_USD'));
    return Number.isFinite(n) && n > 0 ? n : 1;
  },
  /** Clé API YouTube Data v3 (abonnés, titres, dates, vues). Absente : seules les données du scraper servent. */
  get youtubeApiKey() {
    return read('YOUTUBE_API_KEY');
  },
  /**
   * Unités du quota YouTube Data (10 000 par jour et par projet Google) gardées pour la découverte de chaînes par
   * recherche (100 unités par recherche). 2 000 par défaut, soit 20 recherches ; le reste (≈ 300 unités par jour pour
   * 200 chaînes) sert à la détection des nouvelles vidéos, aux vues et aux niches.
   */
  get youtubeSearchDailyUnits() {
    const raw = read('YOUTUBE_SEARCH_DAILY_UNITS');
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 2000;
  },
  /** Clé Nexscope (enrichissement des produits Amazon : prix, note, avis, catégorie). Absente : pas d'enrichissement. */
  /** Clé de l'API OpenAI : générateur de scripts Short de l'offre Pro. Serveur seulement. */
  get openaiApiKey() {
    return read('OPENAI_API_KEY');
  },
  /**
   * Modèle OpenAI des scripts. Défaut : gpt-6-luna, le moins cher des modèles en service qui gèrent les sorties JSON
   * structurées, au français correct (comparaison mesurée par Tracktout, ses décisions 115-116 ; DECISIONS.md 92).
   */
  get openaiModel() {
    return read('OPENAI_MODEL') || 'gpt-6-luna';
  },
  /** Raisonnement des appels (`reasoning.effort`) : « low » par défaut (deux fois plus rapide, moins de jetons facturés). */
  get openaiReasoningEffort(): 'none' | 'low' | 'medium' | 'high' | null {
    const value = read('OPENAI_REASONING_EFFORT').toLowerCase() || 'low';
    return value === 'none' || value === 'low' || value === 'medium' || value === 'high' ? value : null;
  },
  /** Plafond des dépenses OpenAI du mois, en dollars (10 $ par défaut) : au-delà, plus aucun script jusqu'au 1er. */
  get openaiMonthlyBudgetUsd() {
    const raw = read('OPENAI_MONTHLY_BUDGET_USD');
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) && n >= 0 ? n : 10;
  },
  /** Prix d'un modèle hors de la table connue, en dollars par million de jetons (entrée, sortie). */
  get openaiPriceOverride(): { input: number; output: number } | null {
    const input = Number(read('OPENAI_PRICE_INPUT_PER_MTOK'));
    const output = Number(read('OPENAI_PRICE_OUTPUT_PER_MTOK'));
    return input > 0 && output > 0 ? { input, output } : null;
  },
  get nexscopeApiKey() {
    return read('NEXSCOPE_API_KEY');
  },
  /** Plafond de crédits Nexscope par jour par défaut (modifiable ensuite dans l'admin). */
  get nexscopeDailyCredits() {
    return positiveInt(read('NEXSCOPE_DAILY_CREDITS_FR') || read('NEXSCOPE_DAILY_CREDITS'), 300);
  },
  /** Plafond de crédits Nexscope par jour et par marché (NEXSCOPE_DAILY_CREDITS_FR / _US, 300 par défaut). */
  nexscopeDailyCreditsFor(market: 'FR' | 'US'): number {
    return market === 'FR' ? this.nexscopeDailyCredits : positiveInt(read('NEXSCOPE_DAILY_CREDITS_US'), 300);
  },
  /** Prix d'un crédit Nexscope en dollars (défaut : forfait mesuré par Tracktout, 19 $ pour 24 000 crédits). */
  get nexscopeUsdPerCredit() {
    const n = Number(read('NEXSCOPE_USD_PER_CREDIT'));
    return Number.isFinite(n) && n > 0 ? n : 19 / 24_000;
  },
  /** Plafond total des services payants (Apify + Nexscope) par mois, en dollars. */
  /** Jours d'historique de vues quotidien gardés (35 au moins : les vues gagnées sur 30 jours en ont besoin). */
  get dailyViewsRetentionDays() {
    return Math.max(35, positiveInt(read('DAILY_VIEWS_RETENTION_DAYS'), 90));
  },
  /** Taille de la base au-delà de laquelle l'admin affiche une alerte, en Mo (forfait gratuit de Supabase : 500 Mo). */
  get dbSizeAlertMb() {
    return positiveInt(read('DB_SIZE_ALERT_MB'), 400);
  },
  get dbSizeLimitMb() {
    return positiveInt(read('DB_SIZE_LIMIT_MB'), 500);
  },
  get costMonthlyLimitUsd() {
    const n = Number(read('COST_MONTHLY_LIMIT_USD'));
    return Number.isFinite(n) && n > 0 ? n : 30;
  },
  /** Part du budget Apify du jour gardée pour l'espion (le relevé ne l'utilise pas). */
  get apifySpyReserveUsd() {
    const raw = read('APIFY_SPY_RESERVE_USD').trim();
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) && n >= 0 ? n : 0.3;
  },
  /** Fenêtre de la première détection d'une chaîne : vidéos publiées depuis ce nombre de jours. */
  get apifyFirstScanDays() {
    return positiveInt(read('APIFY_FIRST_SCAN_DAYS'), 14);
  },
  /** Clé API de compte Whop (serveur seulement). */
  get whopApiKey() {
    return read('WHOP_API_KEY');
  },
  /** Secret `ws_…` du webhook Whop. */
  get whopWebhookSecret() {
    return read('WHOP_WEBHOOK_SECRET');
  },
  get whopApiBase() {
    return (read('WHOP_API_BASE') || 'https://api.whop.com/api/v1').replace(/\/+$/, '');
  },
  get cronSecret() {
    return read('CRON_SECRET');
  },
  /** Resend (alertes e-mail des concurrents). Vide : e-mails simulés en local, non envoyés en production. */
  get resendApiKey() {
    return read('RESEND_API_KEY');
  },
  /** Expéditeur sur un domaine vérifié dans Resend, ex. « Tagtout <alertes@ton-domaine.fr> ». */
  get emailFrom() {
    return read('EMAIL_FROM');
  },
  /** Adresse de réponse (facultative). */
  get emailReplyTo() {
    return read('EMAIL_REPLY_TO');
  },
  /** Secret de signature du webhook Resend (whsec_…) : rebonds et plaintes = désinscription automatique. */
  get resendWebhookSecret() {
    return read('RESEND_WEBHOOK_SECRET');
  },
  /** Adresse publique : NEXT_PUBLIC_SITE_URL, sinon l'adresse principale fournie par Netlify (URL), sinon le local. */
  get siteUrl() {
    return (read('NEXT_PUBLIC_SITE_URL') || read('URL') || 'http://localhost:3000').replace(/\/$/, '');
  },
  get adminEmails(): string[] {
    return read('ADMIN_EMAILS')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  },
  get localAuthSecret() {
    return read('LOCAL_AUTH_SECRET') || 'tagtout-mode-local-uniquement-ne-pas-utiliser-en-production';
  },
  get localDbPath() {
    return read('LOCAL_DB_PATH') || '.data/local-db.json';
  },
};

/** Supabase est utilisé seulement si les trois clés sont présentes. */
export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey && env.supabaseServiceKey);
}

/** Mode local : aucune clé Supabase, base JSON, comptes locaux (mot de passe), lien « mot de passe oublié » affiché à l'écran. */
export function isLocalMode(): boolean {
  return !isSupabaseConfigured();
}

/** Site déployé publiquement : sur Netlify (SITE_ID fourni à l'exécution) ou adresse https hors machine locale. */
export function isPublicDeployment(): boolean {
  if (process.env.SITE_ID) return true;
  return /^https:\/\//.test(env.siteUrl) && !/^https:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(env.siteUrl);
}

/** Connexion du mode local (comptes locaux, lien affiché à l'écran) permise seulement sur une machine de développement. */
export function isLocalLoginAllowed(): boolean {
  return isLocalMode() && !isPublicDeployment();
}

export function isWhopConfigured(): boolean {
  return Boolean(env.whopApiKey);
}

export function isResendConfigured(): boolean {
  return Boolean(env.resendApiKey && env.emailFrom);
}

export function isApifyConfigured(): boolean {
  return Boolean(env.apifyToken);
}

/** Adresse admin par défaut en mode local, pour que tout le parcours soit testable sans clé. */
export const LOCAL_ADMIN_EMAIL = 'admin@tagtout.local';

/**
 * Accès offert sans abonnement (formateurs partenaires, testeurs) : adresses e-mail séparées par des virgules dans
 * FREE_ACCESS_EMAILS. La connexion se fait par lien envoyé à l'adresse : seul son propriétaire peut l'utiliser.
 */
export function hasFreeAccess(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.FREE_ACCESS_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const admins = env.adminEmails;
  if (admins.length === 0 && isLocalMode()) return normalized === LOCAL_ADMIN_EMAIL;
  return admins.includes(normalized);
}
