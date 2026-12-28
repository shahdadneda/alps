import { createServer } from 'vite'

// A test session must stay on its starting page even when another build
// writes HTML files nearby. Live reload remains available in npm run dev.
export async function startTestServer() {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  })
  return server.listen()
}
