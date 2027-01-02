import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Local dev only: run the deployed /api/enquiry handler inside `vite dev`
// so the enquiry form can be checked on localhost before deploy.
function devEnquiry(): Plugin {
  return {
    name: 'vefixx-dev-enquiry',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/enquiry', async (req, res) => {
        try {
          const adminRoot = path.resolve(process.cwd(), '..', 'field-attendance-payroll-admin')
          const envFile = path.join(adminRoot, '.env')
          if (fs.existsSync(envFile)) {
            for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
              const i = line.indexOf('=')
              if (i <= 0) continue
              const k = line.slice(0, i).trim()
              const v = line.slice(i + 1).trim().replace(/^["']|["']$/g, '')
              if (!(k in process.env)) process.env[k] = v
            }
          }
          // Placeholder values let the rate-limit module load without Supabase locally.
          if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
          if (!process.env.SUPABASE_SERVICE_ROLE_KEY) process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-dev-key'
          if (!process.env.NODE_ENV) process.env.NODE_ENV = 'development'

          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(Buffer.from(chunk))
          const raw = Buffer.concat(chunks).toString('utf8')
          let body: unknown = {}
          try {
            body = raw ? JSON.parse(raw) : {}
          } catch {
            body = {}
          }

          const fakeReq = { method: req.method, headers: req.headers, body } as any
          const fakeRes: any = {
            statusCode: 200,
            headers: {} as Record<string, string>,
            headersSent: false,
            setHeader(k: string, v: string) {
              this.headers[k.toLowerCase()] = v
            },
            status(code: number) {
              this.statusCode = code
              return this
            },
            json(obj: unknown) {
              this.headersSent = true
              res.statusCode = this.statusCode
              for (const [k, v] of Object.entries(this.headers as Record<string, string>)) res.setHeader(k, String(v))
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(obj))
              return this
            },
            end() {
              this.headersSent = true
              res.statusCode = this.statusCode
              res.end()
            },
          }

          const handlerPath = path.join(adminRoot, 'handlers', 'enquiry.js')
          const mod = await server.ssrLoadModule(handlerPath)
          await mod.default(fakeReq, fakeRes)
          if (!fakeRes.headersSent) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: 'NO_RESPONSE' }))
          }
        } catch (err) {
          console.error('[dev-enquiry] error:', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'DEV_ENQUIRY_ERROR', message: 'Could not send the enquiry locally.' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins = [react(), tailwindcss(), devEnquiry()]
  try {
    // @ts-ignore
    const m = await import('./.vite-source-tags.js')
    plugins.push(m.sourceTags())
  } catch {}

  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_'])
  const processEnvDefines: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    processEnvDefines[`process.env.${key}`] = JSON.stringify(value)
  }

  return {
    plugins,
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'vendor-motion';
            if (id.includes('react') || id.includes('scheduler')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: processEnvDefines,
  }
})
