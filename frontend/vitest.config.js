import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Phase 11: React component tests (jsdom). Pure-logic tests stay on node:test (*.test.js). */
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', include: ['src/**/*.test.jsx'], restoreMocks: true },
});
