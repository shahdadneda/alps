// A single playable file for Finder. Keep the hosted build separate so
// browsers can cache its texture, JS and music independently.
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { outputFiles } = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  minify: true,
  write: false,
  outdir: 'dist',
  target: ['es2022'],
  loader: { '.woff2': 'dataurl', '.svg': 'dataurl' },
  define: { 'import.meta.env.DEV': 'false' },
})
const js = outputFiles.find((o) => o.path.endsWith('.js')).text
const css = outputFiles.find((o) => o.path.endsWith('.css')).text
const notices = await readFile('public/THIRD-PARTY.txt', 'utf8')
let html = (await readFile('index.html', 'utf8'))
  .replace(/<link\s+rel="preload"[^>]*>/g, '')
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script[^>]+src="\/src\/main.ts"[^>]*><\/script>/,
    () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace('</body>', () => '<!--\n' + notices + '\n--></body>')
for (const [file, mime] of [
  ['mark.svg', 'image/svg+xml'],
  ['alps.svg', 'image/svg+xml'],
  ['audio/drift.mp3', 'audio/mpeg'],
  ['audio/powder.mp3', 'audio/mpeg'],
  ['audio/square.mp3', 'audio/mpeg'],
  ['range.webp', 'image/webp'],
  ['range-mobile.webp', 'image/webp'],
]) {
  assert(html.includes('./' + file), 'Unresolved ' + file)
  const asset = await readFile('public/' + file)
  html = html.replaceAll('./' + file, () => 'data:' + mime + ';base64,' + asset.toString('base64'))
}
assert(!html.includes('/src/main.ts'))
await writeFile('Alps.html', html)
console.log('Standalone game written to Alps.html')
