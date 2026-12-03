// Content from outside into the site's database (AGENTS.md, "Импорт контента"):
//
//   bun scripts/import-content.ts discord [--force] [--dry]   announcements -> news, dev-log -> changelog
//   bun scripts/import-content.ts rules [--dry]               the Google document of the rules -> page "rules" (uk)
//
// discord: reads both channels with the bot (DISCORD_BOT_TOKEN), pictures go to public/media/discord/ (WebP when
// ImageMagick's `convert` is there). A post that already exists (same kind and slug) is left alone unless --force, so a
// second run only adds new messages. --dry writes nothing and prints what it would do.
// rules: replaces the Ukrainian text of the page; the bot's format is kept (src/lib/rules.ts).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq } from 'drizzle-orm'
import { db, prepareDatabase, sql } from '../src/db/client'
import { pages, pageTranslations, postTranslations, posts } from '../src/db/schema'
import { env } from '../src/env'
import { messagesToPosts, type DiscordMessage, type ImportedPost } from '../src/lib/discord-import'
import { rulesFromDocText } from '../src/lib/rules'

const CHANNELS = { news: '1557052971450105997', changelog: '1557052916072841216' } as const
const RULES_DOC = '1QdXx8VFR16GkRAJ3ovidpVPWwzWXYoqPDt_Vpc0iBMU'
const MEDIA_DIR = join(import.meta.dir, '../public/media/discord')
const MEDIA_URL = '/static/media/discord'

// Titles for posts that start without one, or with the same one as another post of the day (Discord message id of the first part -> title).
const TITLES: Record<string, string> = {
	'1557735720226127943': 'Пан шукає придворних',
	'1566498121008156684': 'Доступ до тестування',
	'1567258346564878518': 'Пошук пана Суходолу',
	'1571652193495289899': 'Ваш фідбек: економіка, вид від 3 лиця, гайди',
	'1573034910925459558': 'Стартовий набір на коня',
	'1575199934012071968': 'Технічні перезапуски',
	'1577122013552582722': 'Звернення до гравців',
	'1577148163092119695': 'Нічний перезапуск сервера',
	'1577443739775799350': 'Помилка авторизації Discord у лаунчері',
	'1559283647910117388': 'Девлог 12.10.2026 (вечір)',
	'1567248265219678291': 'Мінідевлог 03.11.2026',
	'1573705647525208205': 'Хотфікси 21.11.2026',
	'1574012514633650187': 'Оновлення 22.11.2026',
	'1574038288157642753': 'Хотфікси 22.11.2026',
	'1574053527909703693': 'Додаткові хотфікси 22.11.2026',
	'1573096819423055904': 'Вечірнє звернення: що буде в найближчих патчах',
	'1574087814717644933': 'Хотфікси 22.11.2026 (вечір)',
	'1575259644144779345': 'Перезапуск сервера 25.11.2026',
}

const args = new Set(process.argv.slice(3))
const dry = args.has('--dry')
const force = args.has('--force')

async function discord<T>(path: string): Promise<T> {
	if (!env.DISCORD_BOT_TOKEN) throw new Error('DISCORD_BOT_TOKEN is empty')
	for (;;) {
		const res = await fetch(`https://discord.com/api/v10${path}`, {
			headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': 'DiscordBot (iron-crown-rp.com, 1.0)' },
		})
		if (res.status === 429) {
			const wait = ((await res.json()) as { retry_after?: number }).retry_after ?? 1
			await Bun.sleep(wait * 1000 + 200)
			continue
		}
		if (!res.ok) throw new Error(`Discord ${path}: HTTP ${res.status}`)
		return (await res.json()) as T
	}
}

async function channelMessages(channelId: string): Promise<DiscordMessage[]> {
	const all: DiscordMessage[] = []
	let before = ''
	for (;;) {
		const page = await discord<DiscordMessage[]>(
			`/channels/${channelId}/messages?limit=100${before ? `&before=${before}` : ''}`,
		)
		all.push(...page)
		if (page.length < 100) return all
		before = page[page.length - 1]!.id
	}
}

// "📯┆оголошення" -> "оголошення"
async function channelNames(messages: DiscordMessage[]): Promise<Map<string, string>> {
	const ids = new Set<string>()
	for (const m of messages) {
		for (const x of m.content.matchAll(/<#(\d+)>|discord(?:app)?\.com\/channels\/\d+\/(\d+)/g)) ids.add((x[1] ?? x[2])!)
	}
	const names = new Map<string, string>()
	for (const id of ids) {
		try {
			const ch = await discord<{ name?: string }>(`/channels/${id}`)
			const name = (ch.name ?? '').split('┆').pop()!.replace(/^[^\p{L}\p{N}]+/u, '').trim()
			if (name) names.set(id, name)
		} catch {
			// a channel the bot cannot see keeps the general name
		}
	}
	return names
}

const hasConvert = Bun.which('convert') !== null

// A picture from Discord (its links expire) saved under public/media/discord by its content hash.
async function savePicture(url: string, filename: string): Promise<string> {
	const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (iron-crown-rp.com import)' } })
	if (!res.ok) throw new Error(`picture ${filename}: HTTP ${res.status}`)
	const bytes = new Uint8Array(await res.arrayBuffer())
	const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
	// already saved (and committed) by an earlier run, whatever it was converted to
	const saved = existsSync(MEDIA_DIR) && readdirSync(MEDIA_DIR).find((f) => f.startsWith(`${hash}.`))
	if (saved) return `${MEDIA_URL}/${saved}`
	const ext = hasConvert ? 'webp' : (filename.split('.').pop() ?? 'png').toLowerCase()
	const name = `${hash}.${ext}`
	const target = join(MEDIA_DIR, name)
	if (!dry && !existsSync(target)) {
		mkdirSync(MEDIA_DIR, { recursive: true })
		if (hasConvert) {
			const source = join(MEDIA_DIR, `.${hash}.src`)
			await Bun.write(source, bytes)
			const p = Bun.spawnSync(['convert', source, '-resize', '1600x1600>', '-strip', '-quality', '82', target])
			await Bun.file(source).delete()
			if (p.exitCode !== 0) throw new Error(`convert ${filename}: ${p.stderr.toString()}`)
		} else {
			await Bun.write(target, bytes)
		}
	}
	return `${MEDIA_URL}/${name}`
}

async function savePost(kind: 'news' | 'changelog', post: ImportedPost) {
	const [existing] = await db
		.select({ id: posts.id })
		.from(posts)
		.where(and(eq(posts.kind, kind), eq(posts.slug, post.slug)))
	if (existing && !force) return 'kept'
	const pictures: string[] = []
	for (const img of post.images) pictures.push(await savePicture(img.url, img.filename))
	const [cover, ...rest] = pictures
	const bodyMd = [post.bodyMd, ...rest.map((u) => `![](${u})`)].filter(Boolean).join('\n\n')
	if (dry) return existing ? 'would update' : 'would add'
	await db.transaction(async (tx) => {
		const values = { coverUrl: cover ?? null, published: true, publishedAt: post.publishedAt, updatedAt: new Date() }
		const id = existing
			? (await tx.update(posts).set(values).where(eq(posts.id, existing.id)).returning({ id: posts.id }))[0]!.id
			: (await tx.insert(posts).values({ kind, slug: post.slug, ...values }).returning({ id: posts.id }))[0]!.id
		await tx
			.insert(postTranslations)
			.values({ postId: id, lang: 'uk', title: post.title, summary: '', bodyMd })
			.onConflictDoUpdate({
				target: [postTranslations.postId, postTranslations.lang],
				set: { title: post.title, bodyMd },
			})
	})
	return existing ? 'updated' : 'added'
}

async function importDiscord() {
	const roles = new Map(
		(await discord<{ id: string; name: string }[]>(`/guilds/${env.DISCORD_GUILD_ID}/roles`)).map((r) => [
			r.id,
			r.name.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, ''),
		]),
	)
	for (const kind of ['news', 'changelog'] as const) {
		const messages = await channelMessages(CHANNELS[kind])
		const names = await channelNames(messages)
		const list = messagesToPosts(
			kind,
			messages,
			{ guildId: env.DISCORD_GUILD_ID, channelName: (id) => names.get(id), roleName: (id) => roles.get(id) },
			TITLES,
		)
		console.log(`${kind}: ${messages.length} messages -> ${list.length} posts`)
		for (const post of list) {
			const result = await savePost(kind, post)
			console.log(`  ${result.padEnd(12)} ${post.slug}  "${post.title}"  (${post.images.length} pictures)`)
			if (dry && process.env.SHOW_BODY) console.log(post.bodyMd.replace(/^/gm, '      | '))
		}
	}
}

async function importRules() {
	const res = await fetch(`https://docs.google.com/document/d/${RULES_DOC}/export?format=txt`)
	if (!res.ok) throw new Error(`rules document: HTTP ${res.status}`)
	const { title, md } = rulesFromDocText(await res.text())
	const count = md.match(/^\*\*\d+\.\d/gm)?.length ?? 0
	console.log(`rules: "${title}", ${md.length} characters, ${count} numbered points`)
	if (dry) return console.log(md)
	await db.insert(pages).values({ key: 'rules' }).onConflictDoNothing()
	await db
		.insert(pageTranslations)
		.values({ pageKey: 'rules', lang: 'uk', title, bodyMd: md })
		.onConflictDoUpdate({ target: [pageTranslations.pageKey, pageTranslations.lang], set: { title, bodyMd: md } })
	await db.update(pages).set({ updatedAt: new Date() }).where(eq(pages.key, 'rules'))
}

const what = process.argv[2]
try {
	if (what !== 'discord' && what !== 'rules') {
		console.error('usage: bun scripts/import-content.ts discord|rules [--dry] [--force]')
		process.exitCode = 2
	} else {
		if (!dry) await prepareDatabase()
		await (what === 'discord' ? importDiscord() : importRules())
	}
} finally {
	await sql.end()
}
