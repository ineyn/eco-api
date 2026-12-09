import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // тести клієнта запускаються окремо в папці eco-frontend
    include: ['tests/**/*.test.js'],
    // тести API працюють з однією тестовою базою, тому файли виконуються послідовно
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    env: { NODE_ENV: 'test' },
  },
});
