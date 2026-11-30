import type { CompetitorNews } from '@/lib/competitors';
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

/**
 * Résumé du jour des nouvelles vidéos avec produits des concurrents surveillés. Pur : testé. HTML en tableaux et
 * styles en ligne (lu partout, y compris Outlook), version texte jointe. Aucun pixel de suivi, aucune promesse de gains.
 */
export function renderCompetitorDigest(news: CompetitorNews[], links: DigestLinks, locale: Locale = 'fr'): { subject: string; html: string; text: string } {
  const t = messages(locale).email.digest;
  const shown = news.slice(0, DIGEST_MAX_VIDEOS);
  const more = news.length - shown.length;
  const app = `${links.siteUrl}/app/concurrents`;
  const title = t.title(news.length);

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
<p style="margin:0;font-size:14px;color:#5F5F5F">${esc(t.intro)}</p>
</td></tr>
<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table></td></tr>
<tr><td style="padding:8px 24px 24px">
${more > 0 ? `<p style="margin:0 0 12px;font-size:14px;color:#5F5F5F">${esc(t.moreVideos(more))}</p>` : ''}
<a href="${esc(app)}" style="display:inline-block;background:#E60000;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px">${esc(t.cta)}</a>
</td></tr>
</table>
<p style="max-width:600px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#5F5F5F">${esc(t.why)}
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
    `${t.cta} : ${app}`,
    '',
    `${t.unsubscribe} : ${links.unsubscribe}`,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');

  return { subject: digestSubject(news, locale), html, text };
}
