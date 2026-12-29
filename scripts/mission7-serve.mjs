import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readRegular } from '../dist/storage.js';

const web = ['style.css','main.js','city.js','sound.js','fallback.js','replay.json','evidence.js',
  'investigation.json','story.js','space-grotesk.woff2'];
const routes = new Map([['/', 'index.html'], ...web.map(name => ['/' + name, name])]);
const types = {html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',woff2:'font/woff2'};
// pnpm may hard-link these two modules. Validate their bytes before exposing them.
const vendor = new Map();
for (const [name,digest] of [
  ['three.module.js','c8211c69345d2e9949dc7a8ac969380497aa0600a5a8ac6a459c8cd02dd9cb8a'],
  ['three.core.js','eb077d2417f61d3e6d9264c317cabc4ea35769ed6b0ab533067292a550784c20']
]) {
  const data = await readFile(new URL('../node_modules/three/build/' + name, import.meta.url));
  if (createHash('sha256').update(data).digest('hex') !== digest) throw Error('Unexpected Three.js build: ' + name);
  vendor.set('/' + name,data);
}

export function preview(port = 4177, presenter = false) {
  const server = createServer(async (req,res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if (!['127.0.0.1','localhost'].some(host => req.headers.host === host + ':' + req.socket.localPort))
      return res.writeHead(403).end();
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
    const route = req.url.split('?')[0];
    if (presenter && req.url === '/') return res.writeHead(302,{Location:'/?present=1'}).end();
    const file = routes.get(route);
    if (!file && !vendor.has(route)) return res.writeHead(404).end();
    try {
      const data = vendor.get(route) ?? await readRegular(fileURLToPath(new URL('../web/' + file,import.meta.url)));
      const mime = types[(file ?? route).split('.').at(-1)];
      res.writeHead(200,{'Content-Type':mime + '; charset=utf-8','Content-Length':data.length});
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404).end();
    }
  });
  return server.listen(port,'127.0.0.1');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const presenter=args.length===1 && args[0]==='--present';
  if (args.length && !presenter && (args.length !== 2 || args[0] !== '--port' || !/^\d+$/.test(args[1])))
    throw Error('Usage: node scripts/mission7-serve.mjs [--present | --port 4177]');
  const server = preview(Number(args[1] ?? 4177),presenter);
  server.once('listening', () => console.log('http://127.0.0.1:' + server.address().port + '/'));
}
