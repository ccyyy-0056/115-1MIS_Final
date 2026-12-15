import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Keep generated caches in the current user's temp directory so another
// Windows account running this checkout does not inherit unwritable caches.
const projectCacheId = createHash('sha256').update(import.meta.url).digest('hex').slice(0, 16)

// GitHub Pages 的網站位於 /<repo>/ 子路徑；部署流程會設定 BASE_PATH，本機開發維持 '/'。
const base = process.env.BASE_PATH || '/'

export default defineConfig({
  base,
  cacheDir: join(tmpdir(), 'campusbuy-vite', projectCacheId),
  plugins: [react()],
})
