import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      PORT: '2567',
      DATABASE_URL: 'mysql://root@127.0.0.1:3306/drawing_party',
      LOG_LEVEL: 'silent',
    },
  },
});
