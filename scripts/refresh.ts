import './load-env';
import { tick } from '@/lib/jobs/refresh';

/** Lance un passage de la tâche planifiée à la main (`npm run refresh -- --force` pour relancer le relevé du jour). */
tick({ force: process.argv.includes('--force') })
  .then((result) => console.log(result))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
