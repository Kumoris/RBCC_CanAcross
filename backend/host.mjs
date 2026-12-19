import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import api from './server.cjs'
import access from './merchantAccess.cjs'
import { merchantMiddleware } from './merchant-dist/deepseek.js'

const merchantAuth = access.merchantAccess(process.env)
const merchant = merchantMiddleware(
  () => process.env.MERCHANT_DEEPSEEK_API_KEY, fetch, process.env.MERCHANT_ORIGIN, merchantAuth?.authenticated
)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const serve = sirv(dist)
const backend = api.configuredServer({hosted:true, merchantAuth})
const handleApi = backend.listeners('request')[0]

const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/api' || path.startsWith('/api/')) return merchant(req, res, () => handleApi(req, res))
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  serve(req, res, () => {
    if (req.headers.accept?.includes('text/html') && !path.split('/').pop().includes('.')) {
      req.url = '/index.html'
      return serve(req, res)
    }
    res.writeHead(404).end()
  })
})
server.once('close', () => backend.close())
api.attachSpeech(server)
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(Number(process.env.PORT || 3000), '0.0.0.0')
export default server
