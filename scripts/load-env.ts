import { loadEnvConfig } from '@next/env';

/** Charge .env.local / .env comme Next le fait, pour les scripts lancés avec tsx. */
loadEnvConfig(process.cwd());
