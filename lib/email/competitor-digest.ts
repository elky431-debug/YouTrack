import type { RadarAlert } from '@/lib/brand-radar';
import type { CompetitorNews } from '@/lib/competitors';
import type { TrendingProduct } from '@/lib/trending';
import type { Locale } from '@/lib/db/types';
import { formatCompact, formatDay, priceOrNull } from '@/lib/format';
import { messages } from '@/lib/i18n';

/** Vidéos détaillées au plus dans un e-mail (les autres sont comptées, avec le lien vers l'appli). */
export const DIGEST_MAX_VIDEOS = 15;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function digestSubject(news: CompetitorNews[], locale: Locale = 'fr'): string {
  const t = messages(locale).email.digest;
  const channels = [...new Set(news.map((x) => x.channel.title))];
  return channels.length === 1 ? t.subjectOne(channels[0], news.length) : t.subjectMany(channels.length, news.length);
}

export interface DigestLinks {
  siteUrl: string;
  unsubscribe: string;
}

/** Alertes des offres Pro (produits qui décollent) et Marque (nouveaux créateurs sur les produits suivis). */
export interface DigestExtras {
  trending?: TrendingProduct[];
  radar?: RadarAlert[];
}

export const DIGEST_MAX_TRENDING = 5;
export const DIGEST_MAX_RADAR = 10;

/**
 * Résumé du jour des nouvelles vidéos avec produits des concurrents surveillés. Pur : testé. HTML en tableaux et
 * styles en ligne (lu partout, y compris Outlook), version texte jointe. Aucun pixel de suivi, aucune promesse de gains.
 */
export function renderCompetitorDigest(
  news: CompetitorNews[],
  links: DigestLinks,
  locale: Locale = 'fr',
  extras: DigestExtras = {},
): { subject: string; html: string; text: string } {
  const t = messages(locale).email.digest;
  const shown = news.slice(0, DIGEST_MAX_VIDEOS);
  const more = news.length - shown.length;
  const trending = (extras.trending ?? []).slice(0, DIGEST_MAX_TRENDING);
  const radar = (extras.radar ?? []).slice(0, DIGEST_MAX_RADAR);
  const app = news.length ? `${links.siteUrl}/app/concurrents` : trending.length ? `${links.siteUrl}/app/produits` : `${links.siteUrl}/app/marque`;
  const title = news.length ? t.title(news.length) : trending.length ? t.titleTrending(trending.length) : t.titleRadar(radar.length);
  const cta = news.length ? t.cta : trending.length ? t.ctaTrending : t.ctaRadar;
  const section = (heading: string, intro: string, rows: string) =>
    `<tr><td style="padding:20px 0 4px;border-top:1px solid #E8E8E8"><p style="margin:0 0 4px;font-size:16px;font-weight:700">${esc(heading)}</p><p style="margin:0 0 8px;font-size:13px;color:#5F5F5F">${esc(intro)}</p><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.5">${rows}</ul></td></tr>`;
  const trendingRows = trending
    .map((x) => {
      const why =
        x.reason === 'createurs'
          ? t.trendingCreators(x.channelsBefore, x.channelsNow)
          : t.trendingViews(formatCompact(x.viewsBefore ?? 0, locale), formatCompact(x.viewsNow ?? 0, locale));
      return `<li style="margin:0 0 6px"><a href="${esc(`${links.siteUrl}/app/produits/${x.product.id}`)}" style="color:#0F0F0F;text-decoration:underline">${esc(x.product.title)}</a> <span style="color:#5F5F5F">(${esc(why)})</span></li>`;
    })
    .join('');
  const radarRows = radar
    .map(
      (x) =>
        `<li style="margin:0 0 6px"><a href="${esc(x.video.url)}" style="color:#0F0F0F;text-decoration:underline">${esc(t.radarLine(x.channel.title, x.product.title, x.tracker.name))}</a></li>`,
    )
    .join('');
  const extraSections = [trending.length ? section(t.trendingTitle, t.trendingIntro, trendingRows) : '', radar.length ? section(t.radarTitle, t.radarIntro, radarRows) : ''].join('');

  const items = shown
    .map((x) => {
      const meta = [x.video.published_at ? formatDay(x.video.published_at, locale) : null, x.video.views !== null ? t.views(formatCompact(x.video.views, locale)) : null, x.video.is_short === true ? t.short : x.video.is_short === false ? t.long : null]
        .filter(Boolean)
        .join(' · ');
      const products = x.products
        .slice(0, 6)
        .map((p) => {
          const detail = [p.merchant, priceOrNull(p.price, p.currency, locale)].filter(Boolean).join(' · ');
          return `<li style="margin:0 0 4px"><a href="${esc(`${links.siteUrl}/app/produits/${p.id}`)}" style="color:#0F0F0F;text-decoration:underline">${esc(p.title)}</a>${detail ? ` <span style="color:#5F5F5F">(${esc(detail)})</span>` : ''}</li>`;
        })
        .join('');
      const extra = x.products.length > 6 ? `<li style="color:#5F5F5F">${esc(t.moreProducts(x.products.length - 6))}</li>` : '';
      return `<tr><td style="padding:16px 0;border-top:1px solid #E8E8E8">
<p style="margin:0 0 4px;font-size:13px;color:#5F5F5F"><strong style="color:#0F0F0F">${esc(x.channel.title)}</strong>${meta ? ` · ${esc(meta)}` : ''}</p>
<p style="margin:0 0 8px;font-size:15px;font-weight:600"><a href="${esc(x.video.url)}" style="color:#0F0F0F;text-decoration:none">${esc(x.video.title)}</a></p>
<ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.45">${products}${extra}</ul>
</td></tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F6F6F6;font-family:Arial,Helvetica,sans-serif;color:#0F0F0F">
<div style="display:none;max-height:0;overflow:hidden">${esc(t.preheader(shown.map((x) => x.channel.title).filter((v, i, a) => a.indexOf(v) === i).join(', ')))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F6F6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E8E8E8;border-radius:12px">
<tr><td style="padding:24px 24px 8px">
<p style="margin:0 0 16px;font-size:18px;font-weight:700">Tag<span style="color:#E60000">tout</span></p>
<h1 style="margin:0 0 8px;font-size:20px;line-height:1.3">${esc(title)}</h1>
${news.length ? `<p style="margin:0;font-size:14px;color:#5F5F5F">${esc(t.intro)}</p>` : ''}
</td></tr>
<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}${extraSections}</table></td></tr>
<tr><td style="padding:8px 24px 24px">
${more > 0 ? `<p style="margin:0 0 12px;font-size:14px;color:#5F5F5F">${esc(t.moreVideos(more))}</p>` : ''}
<a href="${esc(app)}" style="display:inline-block;background:#E60000;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px">${esc(cta)}</a>
</td></tr>
</table>
<p style="max-width:600px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#5F5F5F">${esc(trending.length || radar.length ? t.whyPro : t.why)}
<a href="${esc(links.unsubscribe)}" style="color:#5F5F5F">${esc(t.unsubscribe)}</a> · <a href="${esc(app)}" style="color:#5F5F5F">${esc(t.manage)}</a><br>${esc(t.footer)}</p>
</td></tr></table>
</body></html>`;

  const text = [
    title,
    '',
    ...shown.flatMap((x) => [
      `${x.channel.title} : ${x.video.title}`,
      x.video.url,
      ...x.products.slice(0, 6).map((p) => `  - ${p.title}${p.merchant ? ` (${p.merchant})` : ''}`),
      '',
    ]),
    more > 0 ? t.moreVideos(more) : '',
    ...(trending.length ? [t.trendingTitle, ...trending.map((x) => `  - ${x.product.title} : ${links.siteUrl}/app/produits/${x.product.id}`), ''] : []),
    ...(radar.length ? [t.radarTitle, ...radar.map((x) => `  - ${t.radarLine(x.channel.title, x.product.title, x.tracker.name)} : ${x.video.url}`), ''] : []),
    `${cta} : ${app}`,
    '',
    `${t.unsubscribe} : ${links.unsubscribe}`,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');

  const subject = news.length ? digestSubject(news, locale) : trending.length ? t.subjectTrending(trending.length) : t.subjectRadar(radar.length);
  return { subject, html, text };
}
