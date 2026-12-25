import { defineConfig } from '@playwright/test';

// Another port lets two folders run their browser tests at the same time: E2E_PORT=4180 npm run e2e
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  // Frame times are only reliable when nothing else is running, so those tests go last, one by one.
  projects: [
    { name: 'behaviour', grepInvert: /criterion 1/ },
    { name: 'smoothness', grep: /criterion 1/, dependencies: ['behaviour'], workers: 1 },
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: `npm run build -- --mode e2e && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
