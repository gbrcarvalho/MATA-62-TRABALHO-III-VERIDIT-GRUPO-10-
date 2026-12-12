import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    exclude: ['node_modules/**', 'dist/**', 'scratch/**'],
    env: {
      JWT_SECRET: 'segredo-apenas-para-testes-e2e-0123456789',
      JWT_EXPIRATION: '1200',
      MAIL_PROVIDER: 'console',
      PASSWORD_RESET_URL: 'http://localhost:3000/reset-password',
    },
  },
});
