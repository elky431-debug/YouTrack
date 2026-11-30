import type { Catalog, EarningInput } from '@/lib/db/types';
import { parseVideoId } from '@/lib/youtube-urls';

function key(text: string): string {
  return text.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
}

/** Relie le produit et la vidéo saisis aux fiches Tagtout quand c'est possible (titre exact, lien de vidéo connu). */
export function linkEarning(catalog: Catalog, input: { product: string; video: string | null }): Pick<EarningInput, 'product_id' | 'product_label' | 'video_id' | 'video_label'> {
  const product = catalog.products.find((p) => key(p.title) === key(input.product)) ?? null;
  const videoId = parseVideoId(input.video);
  const video = videoId ? (catalog.videos.find((v) => v.id === videoId) ?? null) : null;
  return {
    product_id: product?.id ?? null,
    product_label: product?.title ?? input.product.trim(),
    video_id: video?.id ?? null,
    video_label: video?.title ?? (input.video?.trim() || null),
  };
}

/** Modèle anglais (mêmes colonnes reconnues : date, product, video, merchant, commission, sales, quantity). */
export const CSV_TEMPLATE_EN = [
  'date;product;video;merchant;commission;sales;quantity;type',
  '2026-11-12;6-quart air fryer;https://www.youtube.com/shorts/xxxxxxxxxxx;Amazon;4.20;139.98;2;direct',
  '2026-11-13;Cordless drill 20V;Drill test under $80;Amazon;2.40;79.90;1;direct',
  '2026-11-13;Phone case (bought after the drill link);Drill test under $80;Amazon;0.45;14.99;1;indirect',
].join('\n');

export const CSV_TEMPLATE = [
  'date;produit;vidéo;marchand;commission;ventes;quantité;type',
  '12/11/2026;Friteuse sans huile 8 L;https://www.youtube.com/shorts/xxxxxxxxxxx;Amazon;4,20;139,98;2;direct',
  '13/11/2026;Perceuse visseuse 18 V;Test perceuse à 80 €;Leroy Merlin;2,40;79,90;1;direct',
  '13/11/2026;Coque de téléphone (achetée après le lien de la friteuse);https://www.youtube.com/shorts/xxxxxxxxxxx;Amazon;0,45;14,99;1;indirect',
].join('\n');
