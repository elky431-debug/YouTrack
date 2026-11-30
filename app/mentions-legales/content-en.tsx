import { LegalPage, Todo } from '@/components/public/legal';
import { BRAND } from '@/lib/brand';

/** English legal notice (translation; the French version prevails). */
export function LegalNoticeEn() {
  return (
    <LegalPage title="Legal notice" updated="November 30, 2026" locale="en">
      <p className="text-sm text-muted">This is an English translation provided for convenience. In case of discrepancy, the French version prevails.</p>
      <section>
        <h2>Publisher</h2>
        <p>
          The {BRAND} website and service are published by <Todo locale="en">first and last name</Todo>, sole trader (French micro-entreprise),
          trading as “{BRAND}”.
        </p>
        <ul>
          <li>
            Address: <Todo locale="en">business or registered postal address</Todo>
          </li>
          <li>
            SIRET (French business ID): <Todo locale="en">14-digit SIRET number</Todo>
          </li>
          <li>
            Registration: <Todo locale="en">French trade register or national business register</Todo>
          </li>
          <li>
            VAT: <Todo locale="en">“VAT not applicable, article 293 B of the French Tax Code” or your EU VAT number</Todo>
          </li>
          <li>
            Contact: <Todo locale="en">contact email address</Todo>
            {' · '}
            Phone: <Todo locale="en">phone number</Todo>
          </li>
          <li>
            Publication director: <Todo locale="en">first and last name</Todo>
          </li>
        </ul>
      </section>
      <section>
        <h2>Hosting</h2>
        <p>
          The website is hosted by Netlify, Inc., <Todo locale="en">Netlify postal address and phone number, from netlify.com</Todo>.
        </p>
        <p>
          Account data is hosted by Supabase, Inc. (supabase.com), on servers located in the European Union:{' '}
          <Todo locale="en">region chosen when creating the Supabase project, e.g. Paris (eu-west-3)</Todo>.
        </p>
      </section>
      <section>
        <h2>Independence from YouTube and merchants</h2>
        <p>
          {BRAND} is an independent service. It is not published, sponsored or endorsed by YouTube, Google, Amazon, Cdiscount, Leroy
          Merlin or SharkNinja. These names are trademarks of their respective owners, mentioned only to describe the service.{' '}
          {BRAND} never connects to its users’ YouTube accounts and never posts anything on their behalf: it presents public
          information about videos and the products tagged in them.
        </p>
      </section>
      <section>
        <h2>Intellectual property</h2>
        <p>
          The texts, visuals and software of the site are protected. Videos, thumbnails and channel names shown remain the property
          of their authors; product photos and descriptions, that of the merchants. The Sora font is used under the SIL Open Font
          License 1.1.
        </p>
      </section>
      <section>
        <h2>Consumer mediation</h2>
        <p>
          In case of a dispute, after a written complaint that has not been satisfactorily answered, EU consumers may use the consumer
          mediator free of charge: <Todo locale="en">name, website and address of the mediator you joined</Todo>. They may also use the
          European online dispute resolution platform.
        </p>
      </section>
    </LegalPage>
  );
}
