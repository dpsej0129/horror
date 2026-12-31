// 모든 코드를 dist/index.html 하나로 묶는다: node tools/bundle.mjs
// three.js 만 index.html 의 importmap 대로 cdn.jsdelivr.net 에서 불러온다. 묶는 도구는 esbuild(버전 고정, npx 로 받음).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { ROOM_FILES, SYSTEM_FILES } from '../core/boot.js';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'dist'), entry = join(root, '.bundle-entry.mjs');
const files = [...ROOM_FILES, ...SYSTEM_FILES];
mkdirSync(out, { recursive: true });
writeFileSync(entry, `import { main } from './core/main.js';\n${files.map((f, i) => `import * as m${i} from './${f}';`).join('\n')}\nmain({ modules: { ${files.map((f, i) => `'${f}': m${i}`).join(', ')} } });\n`);
let code;
try {
  // 이름은 줄이지 않는다. three.js 가 onBeforeCompile 함수의 글자로 셰이더를 구분하므로, 이름을 줄이면 다른 셰이더가 같은 것으로 섞일 수 있다
  code = execFileSync('npx', ['--yes', 'esbuild@0.25.12', entry, '--bundle', '--format=esm', '--external:three', '--minify-whitespace', '--charset=utf8', '--target=es2022', '--log-level=warning'], { cwd: root, maxBuffer: 64e6, encoding: 'utf8' });
} finally { rmSync(entry, { force: true }); }

const html = readFileSync(join(root, 'index.html'), 'utf8'), from = html.indexOf('<script type="module">'), to = html.indexOf('</script>', from);
if (from < 0 || to < 0) throw new Error('index.html 에서 시작 코드를 찾지 못했습니다');
if (/<\/script/i.test(code)) throw new Error('코드에 </script 가 들어 있습니다');
const page = `${html.slice(0, from)}<script type="module">\n${code}${html.slice(to)}`;
writeFileSync(join(out, 'index.html'), page);
console.log(`dist/index.html ${(Buffer.byteLength(page)/1024).toFixed(0)} KB, 모듈 ${files.length}개`);
