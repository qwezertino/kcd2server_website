import { renderMarkdown } from './markdown'
import { slugify } from './slug'

// The rules are the page "rules" from the admin, in Markdown written so that it also reads back as the plain text the
// game's Discord bot parses (../kcd2server/docker/discord_bot/rules.py; it read the Google document's .txt export before):
//
//   ## Основні положення          a section title; the bot reads from "Основні положення" up to "Рекомендації ..."
//   **2.1.** Meta Gaming - ...    a rule: its number in bold, then the text; its further lines follow without an empty line
//   **Покарання:** бан від 7 днів  the punishment the bot offers, the line right under the rule
//
// rulesPlainText() gives that text (route /{lang}/rules.txt), renderRules() the page with anchors (#rule-2-1) and contents.

// "1.", "2.4.", "4.0.4", "1.5.а." at the start of a line (a word right after the dot is allowed: "2.3.Задля")
const CODE = /^(\d+(?:\.\d+)*(?:\.[а-яіїєґ])?\.?)(?!\d)/
// labels that start a line of a rule and are shown in bold
const LABEL = /^(Покарання|Виняток|Виключення|Важливо|Примітка|УВАГА)(:|!+)(?=\s)/
const BULLET = /^([-*•])\s+/
const RECOMMENDATIONS = /^рекомендації/i

function codeOf(line: string): string | null {
	const m = CODE.exec(line)
	return m && m[1]!.includes('.') ? m[1]! : null
}

function boldLabel(line: string): string {
	return line.replace(LABEL, (_, word: string, mark: string) => `**${word}${mark}**`)
}

// The Google document's plain-text export -> { title, Markdown } in the format above.
export function rulesFromDocText(text: string): { title: string; md: string } {
	const lines = text
		.replace(/﻿/g, '')
		.split(/\r?\n/)
		.map((l) => l.replace(/\s+/g, ' ').trim())
	const first = lines.findIndex((l) => l !== '')
	const title = first >= 0 ? lines[first]! : ''
	const blocks: { kind: 'heading' | 'para' | 'list'; lines: string[] }[] = []
	let recommendations = false
	let blank = true
	for (const line of lines.slice(first + 1)) {
		if (!line) {
			blank = true
			continue
		}
		const afterBlank = blank
		blank = false
		const code = codeOf(line)
		const bullet = BULLET.exec(line)
		const last = blocks[blocks.length - 1]
		if (code) {
			const rest = line.slice(code.length).trim()
			blocks.push({ kind: 'para', lines: [`**${code}**${rest ? ' ' + boldLabel(rest) : ''}`] })
		} else if (bullet) {
			const item = `${bullet[1] === '•' ? '-' : bullet[1]} ${boldLabel(line.slice(bullet[0].length))}`
			if (last?.kind === 'list') last.lines.push(item)
			else blocks.push({ kind: 'list', lines: [item] })
		} else if (afterBlank && !LABEL.test(line) && line.length <= 60 && !/[.,;]$/.test(line)) {
			if (RECOMMENDATIONS.test(line)) recommendations = false
			blocks.push({ kind: 'heading', lines: [`${recommendations ? '###' : '##'} ${line}`] })
			if (RECOMMENDATIONS.test(line)) recommendations = true
		} else if (last?.kind === 'para' && !afterBlank) {
			last.lines.push(boldLabel(line))
		} else {
			blocks.push({ kind: 'para', lines: [boldLabel(line)] })
		}
	}
	return { title, md: blocks.map((b) => b.lines.join('\n')).join('\n\n') + '\n' }
}

// One line of the Markdown as plain text: no emphasis marks, links as their text, no escapes.
function plainLine(line: string): string {
	return line
		.replace(/^>\s?/, '')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/\*\*(.+?)\*\*/g, '$1')
		.replace(/__(.+?)__/g, '$1')
		.replace(/(^|[^*\w])\*(?![\s*])([^*]+?)\*(?!\w)/g, '$1$2')
		.replace(/\\([\\`*_{}[\]()#+\-.!>])/g, '$1')
		.trim()
}

// The rules as the plain text the bot parses: sections between empty lines, a rule and its lines one after another.
export function rulesPlainText(title: string, md: string): string {
	const out: string[] = title ? [title, ''] : []
	for (const raw of md.replace(/\r/g, '').split('\n')) {
		const line = raw.trim()
		if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) continue
		const heading = /^#{1,6}\s+(.*)$/.exec(line)
		if (heading) {
			if (out.length && out[out.length - 1] !== '') out.push('')
			out.push(plainLine(heading[1]!), '')
		} else {
			out.push(plainLine(line))
		}
	}
	return out.join('\n').trim() + '\n'
}

export type RulesToc = { id: string; title: string }[]

// The rules page: rules get an anchor (#rule-1-2 for the rules the bot reads, #rec-1-2 in the recommendations), the
// punishment line is marked, every section is listed for the contents.
export function renderRules(md: string): { html: string; toc: RulesToc } {
	const toc: RulesToc = []
	const used = new Set<string>()
	const unique = (id: string) => {
		let out = id
		for (let n = 2; used.has(out); n++) out = `${id}-${n}`
		used.add(out)
		return out
	}
	let prefix = 'rule'
	const html = renderMarkdown(md)
		.replace(
			/<h2>([\s\S]*?)<\/h2>|<p><strong>(\d+(?:\.\d+)*(?:\.[а-яіїєґ])?\.?)<\/strong>\s*/g,
			(whole, h2: string | undefined, code: string | undefined) => {
				if (h2 !== undefined) {
					const text = h2.replace(/<[^>]+>/g, '').trim()
					if (RECOMMENDATIONS.test(text)) prefix = 'rec'
					const id = unique('s-' + (slugify(text, 50) || 'section'))
					toc.push({ id, title: text })
					return `<h2 id="${id}">${h2}</h2>`
				}
				if (!code || !code.includes('.')) return whole
				const id = unique(`${prefix}-${code.replace(/\.$/, '').replace(/\./g, '-')}`)
				return `<p class="rule" id="${id}"><a class="rule-code" href="#${id}">${code}</a> `
			},
		)
		.replace(
			/(<br\s*\/?>\s*)<strong>Покарання:<\/strong>([^<]*)/g,
			'$1<span class="rule-penalty"><strong>Покарання:</strong>$2</span>',
		)
	return { html, toc }
}
