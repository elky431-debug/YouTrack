import Link from 'next/link';
import { LegalPage, Todo } from '@/components/public/legal';
import { BRAND } from '@/lib/brand';
import { formatPlanPrice, PLANS } from '@/lib/plans';
import { WAIVER_TEXTS } from '@/lib/withdrawal';

/** English terms of sale and use (translation; the French version prevails). */
export function TermsEn() {
  return (
    <LegalPage title="Terms of sale and use" updated="November 30, 2026" locale="en">
      <p className="text-sm text-muted">This is an English translation provided for convenience. In case of discrepancy, the French version prevails.</p>
      <p>
        <Todo locale="en">have these terms reviewed by a lawyer before opening sales</Todo>
      </p>
      <section>
        <h2>1. Purpose</h2>
        <p>
          These terms govern the use of the {BRAND} service, published by <Todo locale="en">first and last name, sole trader</Todo> (see the{' '}
          <Link href="/mentions-legales" className="underline">
            legal notice
          </Link>
          ), and the purchase of its subscriptions. Creating an account or subscribing means accepting these terms.
        </p>
      </section>
      <section>
        <h2>2. The service</h2>
        <p>
          {BRAND} helps creators in the YouTube Shopping affiliate program choose which products to tag: channels in their niche and
          the products they tag (“my competitors”), a ranking of products tagged by the tracked channels of the chosen country
          (“winning products”), a page for each product, an analysis of the products a channel tags (“channel spy”), alerts, and
          tracking of the commissions the user enters or imports.
        </p>
        <p>
          Views, rankings, prices, ratings and sales ranks shown come from <strong>third-party, public sources</strong> (public
          YouTube pages read by a provider, the YouTube Data API, merchant data supplied by a provider). They may be incomplete,
          delayed or inaccurate. <strong>{BRAND} does not guarantee any result</strong>: commissions depend on the user’s videos,
          audience, products and the rules set by YouTube and each merchant. Commissions are set and paid by merchants and YouTube,
          never by {BRAND}.
        </p>
        <p>Access to the service requires a paid subscription: there is no free plan and no trial.</p>
      </section>
      <section>
        <h2>3. Plans and prices</h2>
        <ul>
          <li>
            <strong>Creator</strong>: {formatPlanPrice('tagtout', 'US', 'en')} per month (United States) or {formatPlanPrice('tagtout', 'FR', 'en')} per
            month (France): my competitors, winning products, channel spy (3 analyses per day), earnings tracking, competitor alerts.
          </li>
          <li>
            <strong>Founder offer</strong>: {formatPlanPrice('fondateur', 'US', 'en')} per month (United States) or{' '}
            {formatPlanPrice('fondateur', 'FR', 'en')} per month (France), the Creator features, limited to the first {PLANS.fondateur.seats}{' '}
            subscriptions in each country. The founder price is guaranteed as long as the subscription is not canceled; after a
            cancellation, a new subscription is at the current Creator price.
          </li>
          <li>
            <strong>Pro</strong>: {formatPlanPrice('pro', 'US', 'en')} per month (United States) or {formatPlanPrice('pro', 'FR', 'en')} per month
            (France): the Creator plan, plus “taking off” alerts, the AI Short script generator (30 scripts per month), channel spy with
            10 analyses per day, CSV export of lists and “Monetize your old videos” (one new channel analyzed per day).
          </li>
          <li>
            <strong>Brand</strong>: {formatPlanPrice('marque', 'US', 'en')} per month (United States) or {formatPlanPrice('marque', 'FR', 'en')} per
            month (France): the Pro plan, plus the brand radar (tracked products and up to 5 competitors) and creator search. Only public
            information about channels is shown; no creator email address is collected.
          </li>
        </ul>
        <p>
          The country chosen when subscribing sets the currency of the plan and the data shown (channels, videos and products of that
          country); it can be changed later in the account. Payment is collected by Whop, a payment platform: {BRAND} never has access
          to card numbers. Receipts and invoices are available in the user’s Whop account. <Todo locale="en">taxes: VAT status for EU sales, and sales tax handling by Whop for US customers</Todo>
        </p>
      </section>
      <section>
        <h2>4. Term, renewal and cancellation</h2>
        <p>
          Subscriptions are monthly, with no commitment, and renew automatically. The user can cancel at any time from their account
          (“Manage my subscription”): cancellation takes effect at the end of the current month, at no cost; the started month is not
          refunded pro rata. A declined payment suspends access until it is settled.
        </p>
      </section>
      <section>
        <h2>5. Right of withdrawal and immediate access</h2>
        <p>
          In principle, a consumer in the European Union has 14 days from subscribing to withdraw, without giving a reason
          (article L221-18 of the French Consumer Code).
        </p>
        <p>
          {BRAND} gives access to the whole service right after payment. To do so, before the payment page opens, the user must tick
          the following box, which is never pre-ticked: “{WAIVER_TEXTS.en}” Without this box, the payment does not open. By ticking
          it, the user expressly requests that the service start before the end of the 14-day period and expressly waives their right
          of withdrawal (articles L221-25 and L221-28 of the French Consumer Code). The date of this request is recorded and attached
          to the payment.
        </p>
        <p>
          If, despite this waiver, a right of withdrawal were to be granted to the consumer, they would remain liable for an amount
          proportionate to the service provided until they communicated their decision to withdraw (article L221-25), the balance being
          refunded within 14 days by the same payment method. Requests: <Todo locale="en">contact email address</Todo>.
        </p>
      </section>
      <section>
        <h2>6. Affiliate program</h2>
        <p>
          Partners enrolled in the {BRAND} affiliate program on Whop earn a 30% commission on each payment from the customers they
          referred, for as long as those customers stay subscribed. Commissions are calculated and paid by Whop, under the terms of its
          affiliate program. Any fraud (subscribing one’s own accounts, fake accounts, misleading advertising) leads to exclusion from
          the program and cancellation of commissions.
        </p>
      </section>
      <section>
        <h2>7. User obligations</h2>
        <ul>
          <li>Comply with the law and the rules of YouTube, the YouTube Partner Program and YouTube Shopping.</li>
          <li>Clearly disclose any affiliate link and commercial collaboration in their videos, as required by applicable law (in the US, the FTC Endorsement Guides).</li>
          <li>Remain solely responsible for the products they choose to tag and what they say about them.</li>
          <li>Not resell or share their access, nor massively extract the service’s data.</li>
        </ul>
      </section>
      <section>
        <h2>8. Liability</h2>
        <p>
          {BRAND} does its best to provide an available service and useful information, without guaranteeing the accuracy of
          third-party data or continuous availability. It cannot be held liable for loss of income linked to the user’s product choices.
        </p>
      </section>
      <section>
        <h2>9. Personal data</h2>
        <p>
          See the{' '}
          <Link href="/confidentialite" className="underline">
            privacy policy
          </Link>
          .
        </p>
      </section>
      <section>
        <h2>10. Changes, governing law and disputes</h2>
        <p>
          These terms may change; subscribers are notified by email at least 30 days before any significant change. They are governed by
          French law, without depriving consumers of the protection of the mandatory rules of their country of residence. In case of a
          dispute, an amicable solution is sought first.
        </p>
      </section>
    </LegalPage>
  );
}
