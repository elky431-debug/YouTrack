import type { Metadata } from 'next';
import { LegalPage, Todo } from '@/components/public/legal';
import { getRequestLocale } from '@/lib/auth/session';
import { BRAND } from '@/lib/brand';
import { PrivacyEn } from './content-en';

export async function generateMetadata(): Promise<Metadata> {
  return { title: getRequestLocale() === 'en' ? 'Privacy policy' : 'Politique de confidentialité' };
}

export default function ConfidentialitePage() {
  if (getRequestLocale() === 'en') return <PrivacyEn />;
  return (
    <LegalPage title="Politique de confidentialité" updated="30 novembre 2026">
      <section>
        <h2>Qui est responsable de tes données ?</h2>
        <p>
          <Todo>prénom et nom, EI, et adresse</Todo>, éditeur de {BRAND}, est responsable du traitement. Pour toute question ou pour
          exercer tes droits : <Todo>adresse e-mail dédiée, par exemple confidentialite@ton-domaine.fr</Todo>.
        </p>
      </section>
      <section>
        <h2>Ce que nous collectons sur toi, et pourquoi</h2>
        <ul>
          <li>
            <strong>Compte</strong> : ton adresse e-mail et ton mot de passe, pour te connecter, et ton adresse pour te joindre au
            sujet de ton abonnement (exécution du contrat). Le mot de passe n’est jamais conservé en clair : seule son empreinte
            chiffrée est gardée par Supabase.
          </li>
          <li>
            <strong>Abonnement</strong> : offre, statut, dates et identifiant chez Whop. Pour relier ton paiement à ton compte, ton
            identifiant {BRAND} et ton adresse e-mail sont transmis à Whop. Les données de carte sont traitées par Whop uniquement
            (exécution du contrat ; obligations comptables). La date et le texte de ta demande d’accès immédiat (renonciation au
            droit de rétractation, cochée avant le paiement) sont enregistrés et joints au paiement, pour pouvoir en justifier
            (obligation légale).
          </li>
          <li>
            <strong>Utilisation</strong> : produits enregistrés, chaînes que tu analyses avec l’espion (et leur date, pour appliquer
            la limite quotidienne), commissions que tu saisis ou importes (produit, vidéo, montants, marchand, revenu direct ou indirect), ta chaîne et ta niche
            (« Mes concurrents ») et les concurrents que tu surveilles, ton pays (France ou États-Unis) et ta langue. Pour te fournir le
            service (exécution du contrat).
          </li>
          <li>
            <strong>Alertes e-mail</strong> : un e-mail par jour au plus quand tes concurrents surveillés publient des vidéos avec
            produits ; date de chaque envoi et ton choix d’être désinscrit. Tu peux les couper à tout moment, en un clic depuis
            l’e-mail ou dans ton compte. Aucun pixel de suivi ni suivi des clics.
          </li>
          <li>
            <strong>Journaux techniques</strong> de l’hébergeur : nécessaires à la sécurité et au bon fonctionnement (intérêt
            légitime).
          </li>
        </ul>
        <p>
          Nous ne nous connectons jamais à ton compte YouTube. Aucune donnée n’est vendue ni utilisée à des fins publicitaires.
          Les commissions que tu saisis ne sont visibles que par toi.
        </p>
      </section>
      <section>
        <h2>Données publiques des chaînes YouTube</h2>
        <p>
          Pour classer les produits, {BRAND} relève des informations publiques sur des chaînes YouTube : nom et pseudo de la chaîne,
          avatar, nombre d’abonnés, vidéos publiques (titre, date, vues) et produits qui y sont tagués. Base légale : l’intérêt
          légitime d’analyser le marché de l’affiliation YouTube Shopping. Ces informations sont déjà publiques ; aucune donnée
          privée n’est collectée. Si tu es l’auteur d’une chaîne et que tu ne veux plus y figurer, écris à l’adresse ci-dessus :
          elle est retirée et n’est plus relevée.
        </p>
        <p>
          L’offre Marque (radar marque, recherche de créateurs, listes) montre ces mêmes informations publiques et le lien public de
          chaque chaîne. Aucune adresse e-mail ni coordonnée de créateur n’est collectée ni affichée.
        </p>
      </section>
      <section>
        <h2>Nos sous-traitants</h2>
        <ul>
          <li>
            Supabase : base de données et connexion, dans l’Union européenne (Stockholm, Suède).
          </li>
          <li>Netlify : hébergement du site (États-Unis).</li>
          <li>Whop : encaissement des abonnements, reçus, gestion de l’abonnement et programme d’affiliation (États-Unis).</li>
          <li>
            Resend : envoi des e-mails de réinitialisation du mot de passe et des alertes de tes concurrents (ton adresse e-mail et le contenu de l’e-mail),
            <Todo>région choisie chez Resend, par exemple Irlande (UE)</Todo>.
          </li>
          <li>Apify : relevé des pages publiques de YouTube (aucune donnée te concernant).</li>
          <li>Google (API YouTube Data) : informations publiques des chaînes et vidéos (aucune donnée te concernant).</li>
          <li>Nexscope : prix, notes et classements des produits Amazon (aucune donnée te concernant).</li>
          <li>
            OpenAI (États-Unis) : génération des scripts Short de l’offre Pro. Seuls le produit (titre, marchand, prix,
            catégorie) et les titres publics des vidéos qui le taguent sont envoyés, jamais ton adresse e-mail ni tes gains ;
            les demandes ne sont pas conservées par OpenAI pour l’historique (option « store » désactivée).
          </li>
        </ul>
        <p>
          Certains sont établis hors de l’Union européenne ; les transferts sont encadrés par les clauses contractuelles types de la
          Commission européenne ou un mécanisme équivalent. <Todo>vérifier les accords de traitement (DPA) acceptés chez chaque prestataire</Todo>
        </p>
      </section>
      <section>
        <h2>Combien de temps nous les gardons</h2>
        <ul>
          <li>
            Compte, produits enregistrés et commissions saisies : tant que ton compte existe, puis supprimés{' '}
            <Todo>délai après la fin de l’abonnement ou la dernière connexion, par exemple 3 ans</Todo>.
          </li>
          <li>Données d’abonnement : 10 ans pour les pièces comptables (obligation légale) ; la demande d’accès immédiat est gardée avec elles.</li>
          <li>Journaux techniques : selon la durée de conservation de l’hébergeur.</li>
        </ul>
      </section>
      <section>
        <h2>Tes droits</h2>
        <p>
          Tu peux accéder à tes données, les corriger, les supprimer, demander leur portabilité, t’opposer à un traitement ou en
          demander la limitation, en écrivant à l’adresse ci-dessus ; la suppression du compte est faite sous un mois. Tu peux
          supprimer toi-même à tout moment tes commissions (Mes gains › Tout supprimer) et tes produits enregistrés. Tu peux aussi
          saisir la CNIL (cnil.fr).
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          {BRAND} utilise uniquement des cookies strictement nécessaires : ta session de connexion, pendant une heure au plus la
          page à rouvrir après un lien reçu par e-mail, et la langue que tu as choisie avec le sélecteur (un an). Aucun cookie publicitaire, aucun outil de mesure d’audience, aucun pixel :
          aucun bandeau de consentement n’est donc nécessaire.
        </p>
      </section>
    </LegalPage>
  );
}
