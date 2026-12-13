/** Entrées du menu de l'appli : produits gagnants, mes concurrents juste en dessous, espion, anciennes vidéos, gains, enregistrés, compte. */
export type NavIcon = 'products' | 'competitors' | 'spy' | 'oldVideos' | 'earnings' | 'saved' | 'account' | 'admin' | 'brand' | 'creators';

export interface NavItem {
  href: string;
  icon: NavIcon;
  label: string;
  short: string;
  badge?: number;
  admin?: boolean;
  /** Présente dans la barre du bas (téléphone). */
  bottom?: boolean;
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
