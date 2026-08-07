import { defineProject } from 'vitest/config';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(import.meta.dirname, 'src/.env.test') });

export default defineProject({
  test: {
    include: ['src/**/*.spec.ts'],
  },
});
