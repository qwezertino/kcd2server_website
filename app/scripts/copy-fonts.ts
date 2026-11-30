// Self-hosted fonts: the woff2 files site.css names, copied from @fontsource into public/fonts (run at build).
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const out = join(root, 'public/fonts')
mkdirSync(out, { recursive: true })
const files = [
	['cormorant-sc', ['cyrillic-600-normal', 'latin-600-normal', 'cyrillic-700-normal', 'latin-700-normal']],
	['alegreya', ['cyrillic-400-normal', 'latin-400-normal', 'cyrillic-400-italic', 'latin-400-italic', 'cyrillic-700-normal', 'latin-700-normal']],
] as const
for (const [family, variants] of files) {
	for (const v of variants) {
		const name = `${family}-${v}.woff2`
		copyFileSync(join(root, 'node_modules/@fontsource', family, 'files', name), join(out, name))
	}
}
console.log('fonts copied to public/fonts')
