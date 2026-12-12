import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      JWT_SECRET: 'segredo-apenas-para-testes-e2e-do-gateway-0123456789',
      HTTP_TIMEOUT_MS: '200',
    },
  },
});
