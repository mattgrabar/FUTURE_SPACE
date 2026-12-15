import { readFileSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const base = new URL('https://mattgrabar.github.io/FUTURE_SPACE/')
const root = new URL('../docs/', import.meta.url)
const verified = new Set()

function verify(path, parent = base) {
  const url = new URL(path, parent)
  assert(url.href.startsWith(base.href), 'Resource outside project: ' + path)
  const file = new URL(url.href.slice(base.href.length), root)
  assert(statSync(file).size, 'Empty resource: ' + file.pathname)
  verified.add(url.href)
  return url
}

const html = readFileSync(new URL('index.html', root), 'utf8')
for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) verify(path)
for (const file of readdirSync(new URL('assets/', root))) {
  const asset = join('assets', file).replaceAll('\\', '/')
  const url = verify(asset)
  if (file.endsWith('.css')) {
    const css = readFileSync(new URL(asset, root), 'utf8')
    for (const [, path] of css.matchAll(/url\(["']?([^)"']+)/g)) verify(path, url)
  }
  if (file.endsWith('.js')) {
    const js = readFileSync(new URL(asset, root), 'utf8')
    assert(!/["']\/(images|assets)\//.test(js), 'Absolute resource path: ' + file)
    for (const [, path] of js.matchAll(/["'](\.\/[^"']+?\.js)["']/g)) verify(path,url)
  }
}
for (const file of readdirSync(new URL('../public/images/', import.meta.url))) verify('./images/' + file)
assert(statSync(new URL('.nojekyll', root)).isFile())
console.log('GitHub Pages assets verified:', verified.size)
