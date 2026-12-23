import { defineConfig } from '@playwright/test';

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
    baseURL: 'http://localhost:4173',
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    port: 4173,
    reuseExistingServer: false,
  },
});
