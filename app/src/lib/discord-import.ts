import { slugify } from './slug'

// Messages of the project's Discord channels (announcements, dev-log) -> posts of the site. Pure functions; the
// fetching, the pictures and the database are in scripts/import-content.ts.

export type DiscordUser = { id: string; username: string; global_name?: string | null }
export type DiscordMessage = {
	id: string
	type: number
	content: string
	timestamp: string
	author: DiscordUser
	mentions?: DiscordUser[]
	attachments?: { id: string; filename: string; url: string; content_type?: string }[]
	message_reference?: { message_id?: string }
}

export type ImportedPost = {
	ids: string[] // the Discord messages it was made of
	publishedAt: Date
	title: string
	slug: string
	bodyMd: string
	images: { url: string; filename: string }[] // attachments, in order
}

export type ConvertCtx = {
	guildId: string
	channelName: (id: string) => string | undefined
	roleName?: (id: string) => string | undefined
}

const MINUTE = 60_000

// Text of a message as Markdown for the site: no pings, no Discord emoji, mentions and channels as names.
export function discordToMarkdown(msg: DiscordMessage, ctx: ConvertCtx): string {
	const users = new Map((msg.mentions ?? []).map((u) => [u.id, u.global_name || u.username]))
	const channelLink = (id: string, url?: string) =>
		`[#${ctx.channelName(id) ?? 'канал'}](${url ?? `https://discord.com/channels/${ctx.guildId}/${id}`})`
	let text = msg.content
		.replace(/\r/g, '')
		// pings of everyone or of a role say nothing on a web page; a role named inside a sentence stays as its name
		.replace(/\|\|\s*(?:<@&\d+>\s*|@everyone\s*|@here\s*)+\|\|/g, '')
		.replace(/^[ \t]*(?:(?:<@&\d+>|@everyone|@here)[ \t]*)+$/gm, '')
		.replace(/<@&(\d+)>/g, (_, id: string) => {
			const name = ctx.roleName?.(id)
			return name ? `«${name}»` : ''
		})
		.replace(/@everyone|@here/g, '')
		.replace(/<@!?(\d+)>/g, (_, id: string) => `@${users.get(id) ?? 'учасник'}`)
		.replace(/<t:(-?\d+)(?::[tTdDfFR])?>/g, (_, s: string) => kyivDateTime(new Date(Number(s) * 1000)))
		.replace(/<#(\d+)>/g, (_, id: string) => channelLink(id))
		.replace(
			/(?<!\]\()https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/\d+\/(\d+)(?:\/\d+)?/g,
			(url: string, id: string) => channelLink(id, url),
		)
		// Discord's own emoji, then the ordinary ones (the site keeps its texts without emoji)
		.replace(/<a?:\w+:\d+>/g, '')
		.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]️?(?:‍[\p{Extended_Pictographic}]️?)*/gu, '')
		.replace(/[️‍]/g, '')
		// spoilers and small print show as plain text
		.replace(/\|\|([\s\S]+?)\|\|/g, '$1')
		.replace(/^-#\s+/gm, '')
	// "*** whole message in bold italics ***" written with spaces inside: Markdown would print the stars
	text = text.trim().replace(/^\*{3}\s+([\s\S]*?)\s+\*{3}$/, '***$1***')
	return tidy(
		text
			.split('\n')
			.map((line) => {
				const l = line.replace(/[ \t]+$/g, '').replace(/^[ \t]+(?=\S)(?![-*] |\d+\. )/, '')
				// a line wholly in bold is a sub-heading of the post
				const bold = /^\*\*([^*]{1,80}?)\*\*:?$/.exec(l.trim())
				if (bold) return `### ${bold[1]!.trim().replace(/:$/, '')}`
				// Discord's "# Big" inside a post sits under the page's own title
				const head = /^(#{1,3})\s+(.*)$/.exec(l)
				if (head) return `${'#'.repeat(head[1]!.length + 1)} ${head[2]!.trim()}`
				return l
			})
			.join('\n'),
	)
}

function tidy(md: string): string {
	return md
		.split('\n')
		.map((l) => l.replace(/\s+$/, ''))
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
}

export function kyivDateTime(d: Date): string {
	const p = Object.fromEntries(
		new Intl.DateTimeFormat('uk-UA', {
			timeZone: 'Europe/Kyiv',
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			hour12: false,
		})
			.formatToParts(d)
			.map((x) => [x.type, x.value]),
	)
	return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`
}

function kyivDate(d: Date): string {
	return kyivDateTime(d).slice(0, 10)
}

function isoDay(d: Date): string {
	const [day, month, year] = kyivDate(d).split('.')
	return `${year}-${month}-${day}`
}

// Messages one author sent in a row that read as one post: parts sent within minutes, replies to the previous part,
// a short follow-up within the hour ("Сервер піднятий", a lone ping, a link to the trailer).
export function groupMessages(messages: DiscordMessage[], ctx: ConvertCtx): DiscordMessage[][] {
	const sorted = [...messages].filter((m) => m.type === 0 || m.type === 19).sort((a, b) => cmpId(a.id, b.id))
	const groups: DiscordMessage[][] = []
	for (const msg of sorted) {
		const group = groups[groups.length - 1]
		const prev = group?.[group.length - 1]
		if (group && prev && prev.author.id === msg.author.id) {
			const gap = Date.parse(msg.timestamp) - Date.parse(prev.timestamp)
			const reply = msg.type === 19 && group.some((m) => m.id === msg.message_reference?.message_id)
			const text = discordToMarkdown(msg, ctx)
			const short = text.length < 300 && !/^#/m.test(text)
			if (gap <= 5 * MINUTE || (reply && gap <= 60 * MINUTE) || (short && gap <= 60 * MINUTE)) {
				group.push(msg)
				continue
			}
		}
		groups.push([msg])
	}
	return groups
}

function cmpId(a: string, b: string): number {
	return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
}

function firstSentence(text: string, max = 70): string {
	const plain = text
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/[*_#>`]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
	const sentence = /^(.+?[.!?])(\s|$)/.exec(plain)?.[1] ?? plain
	if (sentence.length <= max) return sentence.replace(/[.:]$/, '')
	const cut = sentence.slice(0, max)
	return cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/[,;:\s-]+$/, '') + '…'
}

const GENERIC_DEVLOG =
	/^(девлог|девложик|мінідевлог|опа, девлог|девлог частина перша|традиційний нічний девлог|ночний девлог|вечірній девлог)[.!:]?$/i

// The title of a post and its body without the line the title came from.
export function titleAndBody(
	kind: 'news' | 'changelog',
	md: string,
	when: Date,
	overrides: Record<string, string> = {},
	id = '',
): { title: string; body: string } {
	const lines = md.split('\n')
	const first = lines.findIndex((l) => l.trim() !== '')
	const line = first >= 0 ? lines[first]!.trim() : ''
	const next = lines[first + 1]?.trim() ?? ''
	const without = () => tidy(lines.filter((_, i) => i !== first).join('\n'))
	const fallback = kind === 'changelog' ? `Девлог ${kyivDate(when)}` : firstSentence(md)
	if (overrides[id]) return { title: overrides[id]!, body: md }
	const heading = /^#{2,4}\s+(.+)$/.exec(line)
	if (heading) {
		const title = heading[1]!.replace(/[*_]/g, '').replace(/:$/, '').trim()
		if (kind === 'changelog' && GENERIC_DEVLOG.test(title)) return { title: fallback, body: md }
		return { title, body: without() }
	}
	// a short first line on its own, like "Вакантна посада" over the text
	const plain = line.replace(/[*_]/g, '').trim()
	if (plain.length <= 50 && !/[.!?:,;…]$/.test(plain) && (next === '' || /^([-*] |#)/.test(next))) {
		if (kind === 'changelog' && GENERIC_DEVLOG.test(plain)) return { title: fallback, body: md }
		return { title: plain, body: without() }
	}
	return { title: fallback, body: md }
}

// The posts of one channel, oldest first, with unique slugs ("2026-11-14-vidkryttia-serveru").
export function messagesToPosts(
	kind: 'news' | 'changelog',
	messages: DiscordMessage[],
	ctx: ConvertCtx,
	overrides: Record<string, string> = {},
): ImportedPost[] {
	const posts: ImportedPost[] = []
	const slugs = new Set<string>()
	for (const group of groupMessages(messages, ctx)) {
		const head = group[0]!
		const parts: string[] = []
		for (const msg of group) {
			const text = discordToMarkdown(msg, ctx)
			// a follow-up that only repeats a link already in the post
			if (text && parts.some((p) => p.includes(text)) && !/\s/.test(text)) continue
			if (text) parts.push(text)
		}
		const images = group.flatMap((m) =>
			(m.attachments ?? [])
				.filter((a) => (a.content_type ?? '').startsWith('image/'))
				.map((a) => ({ url: a.url, filename: a.filename })),
		)
		const md = tidy(parts.join('\n\n'))
		if (!md && images.length === 0) continue
		const when = new Date(head.timestamp)
		const { title, body } = titleAndBody(kind, md, when, overrides, head.id)
		const base = `${isoDay(when)}-${kind === 'changelog' && title.startsWith('Девлог ') ? 'devloh' : slugify(title, 60) || 'post'}`
		let slug = base
		for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`
		slugs.add(slug)
		posts.push({ ids: group.map((m) => m.id), publishedAt: when, title, slug, bodyMd: body, images })
	}
	return posts
}
