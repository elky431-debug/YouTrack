import './load-env';
import { readFileSync } from 'node:fs';
import { getRepo } from '@/lib/db';
import { addWatchedChannels } from '@/lib/channels';

/**
 * Ajoute une liste de chaînes à surveiller (une adresse ou un @pseudo par ligne ; les lignes vides et celles qui
 * commencent par # sont ignorées). Usage : npm run channels:import -- chaines.txt
 */
async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Donne le fichier de chaînes : npm run channels:import -- chaines.txt');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const result = await addWatchedChannels(getRepo(), lines);
  console.log(`${result.added} ajoutées, ${result.already} déjà surveillées, ${result.invalid.length} illisibles.`);
  for (const line of result.invalid) console.log(`  illisible : ${line}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
