import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname) },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    env: {
      // Les tests tournent toujours en mode local, sans aucune clé.
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      SUPABASE_SECRET_KEY: '',
      APIFY_TOKEN: '',
      YOUTUBE_API_KEY: '',
      WHOP_API_KEY: '',
      WHOP_WEBHOOK_SECRET: '',
      CRON_SECRET: '',
      LOCAL_DB_PATH: '.data/test-db.json',
    },
  },
});
