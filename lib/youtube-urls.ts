/**
 * Lecture des adresses YouTube collées par les utilisateurs (espion de chaînes) et des listes de chaînes (admin).
 */

export type ChannelRef =
  | { kind: 'id'; id: string; url: string }
  | { kind: 'handle'; handle: string; url: string }
  | { kind: 'legacy'; name: string; url: string };

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const HANDLE = /^@[A-Za-z0-9._\-À-ɏ]{2,100}$/;

/** Reconnaît `@pseudo`, `youtube.com/@pseudo`, `/channel/UC…`, `/c/nom`, `/user/nom` (avec ou sans https, m., www.). */
export function parseChannelUrl(input: string): ChannelRef | null {
  const raw = input.trim();
  if (!raw) return null;
  if (HANDLE.test(raw)) return { kind: 'handle', handle: raw, url: `https://www.youtube.com/${raw}` };
  if (CHANNEL_ID.test(raw)) return { kind: 'id', id: raw, url: `https://www.youtube.com/channel/${raw}` };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, '').toLowerCase();
  if (host !== 'youtube.com' && host !== 'music.youtube.com') return null;
  const parts = url.pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  const [first, second] = parts;
  if (!first) return null;
  if (first.startsWith('@') && HANDLE.test(first)) return { kind: 'handle', handle: first, url: `https://www.youtube.com/${first}` };
  if (first === 'channel' && second && CHANNEL_ID.test(second)) return { kind: 'id', id: second, url: `https://www.youtube.com/channel/${second}` };
  if ((first === 'c' || first === 'user') && second) return { kind: 'legacy', name: second, url: `https://www.youtube.com/${first}/${second}` };
  return null;
}

/** Identifiant d'une vidéo à partir de son adresse (watch, shorts, youtu.be, embed, live) ou de l'identifiant seul. */
export function parseVideoId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = url.hostname.replace(/^(www|m)\./, '').toLowerCase();
    if (host === 'youtu.be') return valid(url.pathname.slice(1).split('/')[0]);
    if (host === 'youtube.com') {
      const v = url.searchParams.get('v');
      if (v) return valid(v);
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
    }
  } catch {
    return null;
  }
  return null;
}

function valid(id: string | undefined): string | null {
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export function videoUrl(id: string, isShort?: boolean | null): string {
  return isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
}

export function videoThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** Identifiant interne d'une chaîne : `UC…` si connu, sinon le pseudo en minuscules. */
export function channelKey(ref: ChannelRef): string {
  if (ref.kind === 'id') return ref.id;
  if (ref.kind === 'handle') return ref.handle.toLowerCase();
  return `c:${ref.name.toLowerCase()}`;
}
