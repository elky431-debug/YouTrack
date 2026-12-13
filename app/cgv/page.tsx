import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, Todo } from '@/components/public/legal';
import { BRAND } from '@/lib/brand';
import { getRequestLocale } from '@/lib/auth/session';
import { formatPlanPrice, PLANS } from '@/lib/plans';
import { WAIVER_TEXT } from '@/lib/withdrawal';
import { TermsEn } from './content-en';

export async function generateMetadata(): Promise<Metadata> {
  return { title: getRequestLocale() === 'en' ? 'Terms of sale' : 'Conditions générales de vente' };
}

export default function CgvPage() {
  if (getRequestLocale() === 'en') return <TermsEn />;
  return (
    <LegalPage title="Conditions générales de vente et d’utilisation" updated="30 novembre 2026">
      <p>
        <Todo>faire relire ces conditions par un juriste avant l’ouverture des ventes</Todo>
      </p>
      <section>
        <h2>1. Objet</h2>
        <p>
          Ces conditions encadrent l’utilisation du service {BRAND}, édité par <Todo>prénom et nom, EI</Todo> (voir les{' '}
          <Link href="/mentions-legales" className="underline">
            mentions légales
          </Link>
          ), et la souscription de ses abonnements. Créer un compte ou s’abonner vaut acceptation de ces conditions.
        </p>
      </section>
      <section>
        <h2>2. Le service</h2>
        <p>
          {BRAND} aide les créateurs affiliés au programme YouTube Shopping à choisir les produits à taguer : chaînes de leur niche et
          produits qu’elles taguent (« mes concurrents »), classement des produits tagués par les chaînes suivies du pays choisi
          (« produits gagnants »), fiche de chaque produit, analyse des produits tagués par une chaîne (« espion de chaînes »),
          alertes et suivi des commissions saisies ou importées par l’utilisateur.
        </p>
        <p>
          Les vues, classements, prix, notes et rangs de vente affichés viennent de <strong>sources tierces et publiques</strong>{' '}
          (pages publiques de YouTube lues par un prestataire, API YouTube Data, données de marchands fournies par un prestataire).
          Ils peuvent être incomplets, décalés ou inexacts. <strong>{BRAND} ne garantit aucun résultat</strong> : les commissions
          dépendent des vidéos de l’utilisateur, de son audience, des produits et des règles fixées par YouTube et par chaque
          marchand. Les commissions sont fixées et versées par les marchands et YouTube, jamais par {BRAND}.
        </p>
        <p>L’accès au service demande un abonnement payant : il n’existe ni plan gratuit ni essai.</p>
      </section>
      <section>
        <h2>3. Offres et prix</h2>
        <ul>
          <li>
            <strong>Créateur</strong> : {formatPlanPrice('tagtout', 'FR')} par mois (France) ou {formatPlanPrice('tagtout', 'US')} par mois
            (États-Unis) : mes concurrents, produits gagnants, espion de chaînes (3 analyses par jour), suivi des gains, alertes des
            concurrents.
          </li>
          <li>
            <strong>Offre fondateur</strong> : {formatPlanPrice('fondateur', 'FR')} par mois (France) ou {formatPlanPrice('fondateur', 'US')}{' '}
            par mois (États-Unis), les fonctionnalités de l’offre Créateur, réservée aux {PLANS.fondateur.seats} premières souscriptions
            de chaque pays. Le prix fondateur est garanti tant que l’abonnement n’est pas résilié ; après une résiliation, un nouvel
            abonnement se fait au prix de l’offre Créateur en vigueur.
          </li>
          <li>
            <strong>Pro</strong> : {formatPlanPrice('pro', 'FR')} par mois (France) ou {formatPlanPrice('pro', 'US')} par mois (États-Unis) :
            l’offre Créateur, plus les alertes « produit qui décolle », le générateur de scripts Short par intelligence artificielle
            (30 scripts par mois), l’espion de chaînes à 10 analyses par jour, l’export CSV des listes et « Monétise tes anciennes
            vidéos » (une nouvelle chaîne analysée par jour).
          </li>
          <li>
            <strong>Marque</strong> : {formatPlanPrice('marque', 'FR')} par mois (France) ou {formatPlanPrice('marque', 'US')} par mois
            (États-Unis) : l’offre Pro, plus le radar marque (produits suivis et jusqu’à 5 concurrents) et la recherche de créateurs.
            Seules des informations publiques sur les chaînes sont affichées ; aucune adresse e-mail de créateur n’est collectée.
          </li>
        </ul>
        <p>
          Le pays choisi à la souscription fixe la devise de l’offre et les données affichées (chaînes, vidéos et produits de ce
          pays) ; il peut être changé ensuite dans le compte. Prix en euros pour la France, en dollars américains pour les
          États-Unis, <Todo>« TVA non applicable, article 293 B du CGI » si tu es en franchise en base de TVA, sinon « toutes taxes comprises »</Todo>.
          Le paiement est encaissé par Whop, plateforme de paiement : {BRAND} n’a jamais accès aux numéros de carte. Les reçus et
          factures sont disponibles dans l’espace Whop de l’utilisateur.
        </p>
      </section>
      <section>
        <h2>4. Durée, renouvellement et résiliation</h2>
        <p>
          Les abonnements sont mensuels, sans engagement, et se renouvellent automatiquement à chaque échéance. L’utilisateur peut
          résilier à tout moment depuis son compte (« Gérer mon abonnement ») : la résiliation prend effet à la fin du mois en
          cours, sans frais ; le mois commencé n’est pas remboursé au prorata. Un paiement refusé suspend l’accès jusqu’à sa
          régularisation.
        </p>
      </section>
      <section>
        <h2>5. Droit de rétractation et accès immédiat</h2>
        <p>
          En principe, le consommateur dispose d’un délai de 14 jours à compter de la souscription pour se rétracter, sans avoir
          à se justifier (article L221-18 du Code de la consommation).
        </p>
        <p>
          {BRAND} donne accès à l’ensemble du service dès le paiement. Pour cela, avant d’ouvrir la page de paiement,
          l’utilisateur doit cocher la case suivante, qui n’est jamais cochée d’avance : « {WAIVER_TEXT} » Sans cette case, le
          paiement ne s’ouvre pas. En la cochant, l’utilisateur demande expressément que le service commence avant la fin du
          délai de 14 jours et renonce expressément à son droit de rétractation (articles L221-25 et L221-28 du Code de la
          consommation). La date de cette demande est enregistrée et jointe au paiement.
        </p>
        <p>
          Si, malgré cette renonciation, un droit de rétractation devait être reconnu au consommateur, il resterait redevable
          d’un montant proportionnel au service fourni jusqu’à la communication de sa décision de se rétracter
          (article L221-25), le solde lui étant remboursé sous 14 jours sur le même moyen de paiement. Toute demande s’adresse
          à <Todo>adresse e-mail de contact</Todo>.
        </p>
        <p>
          La confirmation de la commande, qui reprend cette demande d’accès immédiat et cette renonciation, est envoyée par
          e-mail après le paiement (reçu Whop). <Todo>vérifier que le reçu Whop mentionne la renonciation, sinon l’envoyer par e-mail</Todo>
        </p>
      </section>
      <section>
        <h2>6. Programme d’affiliation</h2>
        <p>
          Les partenaires inscrits au programme d’affiliation de {BRAND} sur Whop perçoivent une commission de 30 % sur chaque
          paiement des clients qu’ils ont apportés, tant que ces clients restent abonnés. Les commissions sont calculées et versées
          par Whop, selon les conditions de son programme d’affiliation. Toute fraude (abonnements de ses propres comptes, faux
          comptes, publicité trompeuse) entraîne l’exclusion du programme et l’annulation des commissions.
        </p>
      </section>
      <section>
        <h2>7. Obligations de l’utilisateur</h2>
        <ul>
          <li>Respecter la loi, les règles de YouTube, du Programme Partenaire YouTube et de YouTube Shopping.</li>
          <li>
            Signaler clairement tout lien affilié et toute collaboration commerciale dans ses vidéos, conformément à la loi du 9 juin
            2023 sur l’influence commerciale.
          </li>
          <li>Rester seul responsable des produits qu’il choisit de taguer et de ce qu’il en dit.</li>
          <li>Ne pas revendre ni partager son accès, ni extraire massivement les données du service.</li>
        </ul>
      </section>
      <section>
        <h2>8. Responsabilité</h2>
        <p>
          {BRAND} met tout en œuvre pour fournir un service disponible et des informations utiles, sans garantie d’exactitude des
          données tierces ni de disponibilité continue. Sa responsabilité ne peut être engagée pour des pertes de revenus liées aux
          choix de produits de l’utilisateur.
        </p>
      </section>
      <section>
        <h2>9. Données personnelles</h2>
        <p>
          Voir la{' '}
          <Link href="/confidentialite" className="underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </section>
      <section>
        <h2>10. Modification, droit applicable et litiges</h2>
        <p>
          Ces conditions peuvent évoluer ; les abonnés sont prévenus par e-mail au moins 30 jours avant toute modification
          importante. Elles sont soumises au droit français. En cas de litige, une solution amiable est recherchée en priorité, puis
          le recours gratuit au médiateur de la consommation est possible (voir les mentions légales).
        </p>
      </section>
    </LegalPage>
  );
}
