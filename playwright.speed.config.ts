import { defineConfig } from '@playwright/test';

// Speed with many cards: npm run speed. Not part of `npm run e2e` or CI, since a shared machine says little.
const PORT = Number(process.env.E2E_PORT ?? 4179);

export default defineConfig({
  testDir: 'tests/speed',
  workers: 1,
  timeout: 600_000,
  reporter: 'line',
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', viewport: { width: 1280, height: 800 } },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
