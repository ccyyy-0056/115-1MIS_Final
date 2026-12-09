import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Keep generated caches in the current user's temp directory so another
// Windows account running this checkout does not inherit unwritable caches.
const projectCacheId = createHash('sha256').update(import.meta.url).digest('hex').slice(0, 16)

export default defineConfig({
  cacheDir: join(tmpdir(), 'campusbuy-vite', projectCacheId),
  plugins: [react()],
})
