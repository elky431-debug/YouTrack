import { LegalPage, Todo } from '@/components/public/legal';
import { BRAND } from '@/lib/brand';

/** English privacy policy (translation; the French version prevails). */
export function PrivacyEn() {
  return (
    <LegalPage title="Privacy policy" updated="November 30, 2026" locale="en">
      <p className="text-sm text-muted">This is an English translation provided for convenience. In case of discrepancy, the French version prevails.</p>
      <section>
        <h2>Who is responsible for your data?</h2>
        <p>
          <Todo locale="en">first and last name, sole trader, and address</Todo>, publisher of {BRAND}, is the data controller. For any
          question or to exercise your rights: <Todo locale="en">dedicated email address, e.g. privacy@your-domain.com</Todo>.
        </p>
      </section>
      <section>
        <h2>What we collect about you, and why</h2>
        <ul>
          <li>
            <strong>Account</strong>: your email address and password, to log you in, and your address to contact you about your
            subscription (performance of the contract). The password is never stored in clear text: Supabase only keeps its
            encrypted hash.
          </li>
          <li>
            <strong>Subscription</strong>: plan, status, dates and Whop ID. To link your payment to your account, your {BRAND} ID and email
            address are sent to Whop. Card data is processed by Whop only. The date and text of your immediate-access request (waiver of
            the right of withdrawal, ticked before payment) are recorded and attached to the payment, to be able to prove it (legal
            obligation).
          </li>
          <li>
            <strong>Usage</strong>: saved products, channels you analyze with the spy (and their date, to apply the daily limit),
            commissions you enter or import, your channel and niche (“My competitors”), the competitors you track, your country (France
            or United States) and your language. To provide the service (performance of the contract).
          </li>
          <li>
            <strong>Email alerts</strong>: at most one email a day when your tracked competitors publish videos with products; the date of
            each email and your unsubscribe choice. You can turn them off at any time, in one click from the email or in your account. No
            tracking pixel, no click tracking.
          </li>
          <li>
            <strong>Technical logs</strong> from the host: needed for security and proper operation (legitimate interest).
          </li>
        </ul>
        <p>We never connect to your YouTube account. No data is sold or used for advertising. The commissions you enter are visible only to you.</p>
      </section>
      <section>
        <h2>Public data from YouTube channels</h2>
        <p>
          To rank products, {BRAND} collects public information about YouTube channels: channel name and handle, avatar, subscriber count,
          public videos (title, date, views) and the products tagged in them. Legal basis: the legitimate interest of analyzing the YouTube
          Shopping affiliate market. This information is already public; no private data is collected. If you own a channel and no longer
          want it listed, write to the address above: it will be removed and no longer checked.
        </p>
        <p>
          The Brand plan (brand radar, creator search, lists) shows the same public information and each channel’s public link. No
          creator email address or contact detail is collected or shown.
        </p>
      </section>
      <section>
        <h2>Our processors</h2>
        <ul>
          <li>
            Supabase: database and login, in the European Union (Stockholm, Sweden).
          </li>
          <li>Netlify: website hosting (United States).</li>
          <li>Whop: subscription payments, receipts, subscription management and affiliate program (United States).</li>
          <li>
            Resend: sending password reset emails and competitor alerts (your email address and the email content),{' '}
            <Todo locale="en">region chosen at Resend, e.g. Ireland (EU)</Todo>.
          </li>
          <li>Apify: reading public YouTube pages (no data about you).</li>
          <li>Google (YouTube Data API): public channel and video information (no data about you).</li>
          <li>Nexscope: prices, ratings and ranks of Amazon products (no data about you).</li>
          <li>
            OpenAI (United States): generates the Short scripts of the Pro plan. Only the product (title, merchant, price,
            category) and the public titles of the videos that tag it are sent, never your email address or earnings;
            requests are not kept by OpenAI for history (“store” option off).
          </li>
        </ul>
        <p>
          Some are located outside the European Union; transfers are covered by the European Commission’s standard contractual clauses or
          an equivalent mechanism. <Todo locale="en">check the data processing agreements (DPA) accepted with each provider</Todo>
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <ul>
          <li>
            Account, saved products and commissions entered: as long as your account exists, then deleted{' '}
            <Todo locale="en">period after the end of the subscription or the last login, e.g. 3 years</Todo>.
          </li>
          <li>Subscription data: 10 years for accounting records (legal obligation); the immediate-access request is kept with it.</li>
          <li>Technical logs: according to the host’s retention period.</li>
        </ul>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can access, correct or delete your data, ask for its portability, object to processing or ask for its restriction by writing
          to the address above; account deletion is done within one month. You can delete your commissions (My earnings › Delete all) and
          saved products yourself at any time. EU residents can also contact their data protection authority (in France, the CNIL).
          California residents have the rights provided by the CCPA; {BRAND} does not sell or share personal information.
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          {BRAND} only uses strictly necessary cookies: your login session, for up to one hour the page to reopen after a link received by email, and
          the language you chose with the selector (one year). No advertising cookie, no audience measurement tool, no pixel: no consent
          banner is therefore needed.
        </p>
      </section>
    </LegalPage>
  );
}
