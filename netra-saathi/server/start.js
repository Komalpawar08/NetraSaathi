import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleGeminiRequest } from './gemini.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const port = Number(process.env.PORT || 4173)
const modelName = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
const apiOptions = { apiKey: process.env.GEMINI_API_KEY, modelName }
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.')

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname === '/api/gemini') {
    if (await handleGeminiRequest(req, res, apiOptions)) return
    res.writeHead(405, { Allow: 'POST' }).end()
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  let pathname
  try { pathname = decodeURIComponent(url.pathname) } catch {
    res.writeHead(400).end()
    return
  }
  const file = path.resolve(root, `.${pathname}`)
  const relative = path.relative(root, file)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403).end()
    return
  }

  let target = file
  try {
    const info = await stat(target)
    if (info.isDirectory()) target = path.join(target, 'index.html')
  } catch {
    if (path.extname(pathname)) {
      res.writeHead(404).end('Not found')
      return
    }
    target = path.join(root, 'index.html')
  }

  try {
    const info = await stat(target)
    res.writeHead(200, {
      'Content-Length': info.size,
      'Content-Type': contentTypes[path.extname(target)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': path.basename(target) === 'index.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    })
    if (req.method === 'HEAD') res.end()
    else createReadStream(target).pipe(res)
  } catch {
    res.writeHead(404).end('Not found')
  }
})

server.listen(port, '0.0.0.0', () => {
  console.log(`Netra Saathi listening on port ${port}`)
})
