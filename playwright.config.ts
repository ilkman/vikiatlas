import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const venv = process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : '.venv/bin/python'
const python = existsSync(venv) ? venv : 'python'
const baseURL = 'http://127.0.0.1:8181'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1366, height: 840 },
    reducedMotion: 'reduce',
  },
  webServer: {
    command:
      python +
      ' -m uvicorn backend.main:app --host 127.0.0.1 --port 8181 --no-access-log --no-proxy-headers',
    url: baseURL + '/api/health',
    reuseExistingServer: false,
  },
})
