import { createServer } from 'vite'

export async function viteMiddleware(httpServer) {
  const vite = await createServer({
    root: import.meta.dirname,
    optimizeDeps: { include: ['react-markdown', 'remark-gfm', 'rehype-highlight'] },
    server: { middlewareMode: true, hmr: { server: httpServer }, fs: { allow: [import.meta.dirname] } },
    appType: 'spa',
  })
  return vite.middlewares
}

