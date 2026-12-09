import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages(https://<user>.github.io/chess/)에서는 BASE_PATH=/chess/ 로 빌드한다
  base: process.env.BASE_PATH ?? '/',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
