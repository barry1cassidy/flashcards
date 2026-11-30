import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const roots = [
  join(dirname(fileURLToPath(import.meta.url)), '../src/i18n/locales'),
  'C:/flashcards/frontend/src/i18n/locales',
]

function flatten(value, prefix, out) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out)
    }
    return
  }
  out.add(prefix)
}

for (const root of roots) {
  const files = readdirSync(root).filter((name) => name.endsWith('.json'))
  const en = JSON.parse(readFileSync(join(root, 'en.json'), 'utf8'))
  const enKeys = new Set()
  flatten(en, '', enKeys)
  console.log(`\n${root}  en keys: ${enKeys.size}`)
  for (const file of files) {
    if (file === 'en.json') continue
    const data = JSON.parse(readFileSync(join(root, file), 'utf8'))
    const keys = new Set()
    flatten(data, '', keys)
    const missing = [...enKeys].filter((key) => !keys.has(key))
    const extra = [...keys].filter((key) => !enKeys.has(key))
    if (missing.length === 0 && extra.length === 0) {
      console.log(`${file}: ok`)
    } else {
      console.log(`${file}: missing ${missing.length}, extra ${extra.length}`)
      for (const key of missing) console.log(`  - ${key}`)
      for (const key of extra) console.log(`  + ${key}`)
    }
  }
}
