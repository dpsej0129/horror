// 라이트맵을 다시 굽는다: node tools/bake.mjs  ->  core/bake-data.js, dist/index.html
//   --draft      빛 샘플을 줄여 빠르게 확인
//   --no-open    브라우저를 직접 열 때. 화면에 나온 주소를 크롬이나 엣지로 연다
//   --no-bundle  dist/index.html 은 만들지 않음
//   --port 5199, --workers 8, --sets 1,5
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), argv = process.argv.slice(2), has = (f) => argv.includes(f), value = (f, d) => (has(f) ? argv[argv.indexOf(f) + 1] : d);
const port = Number(value('--port', 5199)), out = join(root, 'core/bake-data.js'), types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const body = (req) => new Promise((yes, no) => { const list = []; req.on('data', (c) => list.push(c)); req.on('end', () => yes(Buffer.concat(list).toString('utf8'))); req.on('error', no); });

const server = http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.method === 'POST') {
    if (path === '/__bake/log') { console.log(await body(req)); res.end(); return; }
    if (path === '/__bake/fail') { res.end(); finish(1); return; }
    if (path === '/__bake/save') {
      const text = await body(req); if (!/export const BAKE = \{/.test(text)) { res.writeHead(400).end('자료가 이상합니다'); return; }
      // --sets 로 한쪽만 구웠으면 나머지는 그대로 둔다
      const pick = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)), fresh = pick(text), old = existsSync(out) ? readFileSync(out, 'utf8') : ''; if (/BAKE = \{/.test(old)) fresh.sets = { ...pick(old).sets, ...fresh.sets };
      writeFileSync(out, `${text.slice(0, text.indexOf('{'))}${JSON.stringify(fresh)};\n`);
      res.end(`core/bake-data.js ${(statSync(out).size/1024).toFixed(0)} KB 저장`); finish(0); return;
    }
  }
  const file = normalize(join(root, path)); if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); createReadStream(file).pipe(res);
});
function finish(code) {
  setTimeout(() => {
    if (!code && !has('--no-bundle')) execFileSync(process.execPath, [join(root, 'tools/bundle.mjs')], { stdio: 'inherit' });
    process.exit(code);
  }, 200);
}
server.listen(port, '127.0.0.1', () => {
  const q = new URLSearchParams(); if (has('--draft')) q.set('draft', 1); for (const k of ['workers', 'sets']) if (has(`--${k}`)) q.set(k, value(`--${k}`)); const url = `http://localhost:${port}/tools/bake.html${q.size ? `?${q}` : ''}`;
  console.log(`굽는 페이지: ${url}`); if (has('--no-open')) return;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url.replaceAll('&', '^&')]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => console.log('브라우저를 열지 못했습니다. 위 주소를 크롬이나 엣지로 여세요.')).unref();
});
