import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

function hostedRevision() {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const sha = git('rev-parse', '--verify', 'HEAD')
  if (
    !/^[a-f0-9]{40}$/.test(sha) ||
    git('status', '--porcelain', '--untracked-files=normal') ||
    // Vite copies ignored files in the public directory too.
    git('ls-files', '--others', '--', 'frontend/public')
  ) {
    throw new Error('Hosted builds require a clean Git checkout at a published commit.')
  }
  return sha
}

export default defineConfig(({ mode }) => ({
  root: 'frontend',
  define: {
    'import.meta.env.SOURCE_REVISION': JSON.stringify(mode === 'hosted' ? hostedRevision() : ''),
  },
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist', emptyOutDir: true, license: { fileName: 'licenses.md' } },
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
  test: { include: ['src/**/*.test.ts'] },
}))
