import { defineConfig } from '@playwright/test'
import { BASE } from './site.config.mjs'

const origin = 'http://localhost:4321'

export default defineConfig({
  testDir: './e2e',
  webServer: {
    // `--ignore-lock` keeps the server in the foreground. Without it, Astro 7
    // sends the server to the background when an agent runs the command.
    command: 'npm run build && npx astro preview --ignore-lock',
    // Health-check the served root, which sits under BASE.
    url: `${origin}${BASE}/`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },
  // Left as the bare origin on purpose: a leading-slash goto() resolves against
  // the origin and would discard a path here. Specs prefix paths with BASE.
  use: { baseURL: origin },
})
