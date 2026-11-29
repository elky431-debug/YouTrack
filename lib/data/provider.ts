import { parisDay } from '@/lib/dates';
import { isApifyConfigured } from '@/lib/env';
import { ApifyProvider } from './apify';
import { SampleProvider } from './sample';
import type { ShoppingDataProvider } from './types';

let override: ShoppingDataProvider | null = null;

/** Tests : impose un fournisseur. */
export function setProviderForTests(p: ShoppingDataProvider | null) {
  override = p;
}

/** Apify si le jeton est là, sinon données d'exemple (toujours signalées à l'écran). */
export function getProvider(): ShoppingDataProvider {
  if (override) return override;
  return isApifyConfigured() ? new ApifyProvider() : new SampleProvider(() => parisDay());
}

export function isSampleData(): boolean {
  return getProvider().name === 'exemple';
}
