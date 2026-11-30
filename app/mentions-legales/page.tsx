import type { Metadata } from 'next';
import { LegalPage, Todo } from '@/components/public/legal';
import { getRequestLocale } from '@/lib/auth/session';
import { BRAND } from '@/lib/brand';
import { LegalNoticeEn } from './content-en';

export async function generateMetadata(): Promise<Metadata> {
  return { title: getRequestLocale() === 'en' ? 'Legal notice' : 'Mentions légales' };
}

export default function MentionsLegalesPage() {
  if (getRequestLocale() === 'en') return <LegalNoticeEn />;
  return (
    <LegalPage title="Mentions légales" updated="30 novembre 2026">
      <section>
        <h2>Éditeur du site</h2>
        <p>
          Le site et le service {BRAND} sont édités par <Todo>prénom et nom</Todo>, entrepreneur individuel (micro-entreprise),
          exerçant sous le nom commercial « {BRAND} » (la mention « EI » ou « Entrepreneur individuel » est obligatoire à côté du nom).
        </p>
        <ul>
          <li>
            Adresse : <Todo>adresse postale de l’entreprise ou de domiciliation</Todo>
          </li>
          <li>
            SIRET : <Todo>numéro SIRET à 14 chiffres</Todo>
          </li>
          <li>
            Immatriculation : <Todo>« RCS de [ville] » pour une activité commerciale, sinon « inscrit au Registre national des entreprises »</Todo>
          </li>
          <li>
            TVA : <Todo>« TVA non applicable, article 293 B du CGI » (franchise en base), ou ton numéro de TVA intracommunautaire</Todo>
          </li>
          <li>
            Contact : <Todo>adresse e-mail de contact</Todo>
            {' · '}
            Téléphone : <Todo>numéro de téléphone (obligatoire pour la vente en ligne)</Todo>
          </li>
          <li>
            Directeur ou directrice de la publication : <Todo>prénom et nom</Todo>
          </li>
        </ul>
      </section>
      <section>
        <h2>Hébergement</h2>
        <p>
          Le site est hébergé par Netlify, Inc., <Todo>adresse postale et numéro de téléphone de Netlify, à reprendre sur netlify.com</Todo>.
        </p>
        <p>
          Les données des comptes sont hébergées par Supabase, Inc. (supabase.com), sur des serveurs situés dans l’Union
          européenne : <Todo>région choisie à la création du projet Supabase, par exemple Paris (eu-west-3)</Todo>.
        </p>
      </section>
      <section>
        <h2>Indépendance vis-à-vis de YouTube et des marchands</h2>
        <p>
          {BRAND} est un service indépendant. Il n’est ni édité, ni sponsorisé, ni approuvé par YouTube, Google, Amazon,
          Cdiscount, Leroy Merlin ou SharkNinja. Ces noms sont des marques de leurs propriétaires respectifs, cités uniquement
          pour décrire le service. {BRAND} ne se connecte jamais au compte YouTube de ses utilisateurs et ne publie rien à leur
          place : il présente des informations publiques sur les vidéos et les produits qui y sont tagués.
        </p>
      </section>
      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          Les textes, visuels et logiciels du site sont protégés. Les vidéos, miniatures et noms de chaînes affichés restent la
          propriété de leurs auteurs ; les photos et descriptions de produits, celle des marchands. La police Sora est utilisée
          sous licence SIL Open Font License 1.1.
        </p>
      </section>
      <section>
        <h2>Médiation de la consommation</h2>
        <p>
          En cas de litige, après une réclamation écrite restée sans réponse satisfaisante, tu peux recourir gratuitement au
          médiateur de la consommation : <Todo>nom, site et adresse du médiateur auquel tu as adhéré (adhésion obligatoire)</Todo>.
          Tu peux aussi utiliser la plateforme européenne de règlement en ligne des litiges.
        </p>
      </section>
    </LegalPage>
  );
}
