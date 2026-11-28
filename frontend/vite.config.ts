/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    css: { include: [/tokens\.css/] },
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
