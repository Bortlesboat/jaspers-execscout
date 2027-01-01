import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
if (manifest.name !== 'execscout' || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
  throw new Error('Unexpected plugin id or version')
}
const files = {}
for (const path of ['package.json', 'plugin.tsx', 'Oversight.tsx', 'styles.css', 'votes.ts', 'README.md', 'LICENSE']) {
  const text = await readFile(join(root, path), 'utf8')
  files['execscout/' + path] = new TextEncoder().encode(text.replaceAll('\r\n', '\n'))
}
const bytes = zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) })
const dir = join(root, 'build')
await mkdir(dir, { recursive: true })
const name = 'execscout-' + manifest.version + '.zip'
await writeFile(join(dir, name), bytes)
console.log(createHash('sha256').update(bytes).digest('hex'), name)
