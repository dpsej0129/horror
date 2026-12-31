// 파일 하나로 실행되는 HTML 만들기 (서버 없이 더블클릭으로 열린다)
//   npm install        처음 한 번 (esbuild)
//   node tools/bundle.mjs [시작 파일=preview/main.js] [출력=preview.html] [HTML 틀=preview/page.html]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const [entry = 'preview/main.js', out = 'preview.html', page = 'preview/page.html'] = process.argv.slice(2);
let esbuild;
try { esbuild = await import('esbuild'); } catch { console.error('esbuild 가 없습니다. npm install 을 먼저 실행하세요.'); process.exit(1); }

const result = await esbuild.build({
  absWorkingDir: root, entryPoints: [entry], bundle: true, minify: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8',
  alias: { three: './vendor/three.module.js' }, legalComments: 'inline', logLevel: 'warning',
});
const code = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = await readFile(root + page, 'utf8');
if (!html.includes('<!--SCRIPT-->')) { console.error(`${page} 에 <!--SCRIPT--> 자리가 없습니다.`); process.exit(1); }
await writeFile(root + out, html.replace('<!--SCRIPT-->', () => `<script type="module">\n${code}\n</script>`));
console.log(`${out} ${(Buffer.byteLength(code)/1024).toFixed(0)}KB`);
