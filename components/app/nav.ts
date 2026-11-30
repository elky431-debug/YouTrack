import { Bookmark, ScanSearch, Shield, Swords, TrendingUp, UserRound, Wallet, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  admin?: boolean;
}

/** Menu de l'appli : produits gagnants, mes concurrents (juste en dessous), espion, gains, enregistrés, compte. */
export const NAV: NavItem[] = [
  { href: '/app/produits', label: 'Produits gagnants', short: 'Produits', icon: TrendingUp },
  { href: '/app/concurrents', label: 'Mes concurrents', short: 'Concurrents', icon: Swords },
  { href: '/app/espion', label: 'Espion de chaînes', short: 'Espion', icon: ScanSearch },
  { href: '/app/gains', label: 'Mes gains', short: 'Gains', icon: Wallet },
  { href: '/app/enregistres', label: 'Enregistrés', short: 'Enregistrés', icon: Bookmark },
  { href: '/app/compte', label: 'Compte', short: 'Compte', icon: UserRound },
  { href: '/admin', label: 'Admin', short: 'Admin', icon: Shield, admin: true },
];
