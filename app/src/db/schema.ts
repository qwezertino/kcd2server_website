import {
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	serial,
	text,
	timestamp,
	uniqueIndex,
} from 'drizzle-orm/pg-core'

// Languages of the site's content. A new one = a value here, a dictionary in src/i18n, a migration.
export const langEnum = pgEnum('lang', ['uk', 'en'])
export const postKindEnum = pgEnum('post_kind', ['news', 'changelog'])

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updated = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()

// A Discord account that signed in at least once.
export const users = pgTable('users', {
	id: serial('id').primaryKey(),
	discordId: text('discord_id').notNull().unique(),
	username: text('username').notNull(),
	globalName: text('global_name'),
	avatar: text('avatar'),
	createdAt: created(),
	lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
})

// A browser session. The cookie carries a random token; only its SHA-256 is stored. Discord roles are cached here and
// asked again when older than ROLES_TTL (src/auth/session.ts).
export const sessions = pgTable(
	'sessions',
	{
		id: text('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		roles: text('roles').array().notNull().default([]),
		inGuild: boolean('in_guild').notNull().default(false),
		rolesCheckedAt: timestamp('roles_checked_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: created(),
	},
	(t) => [index('sessions_user_idx').on(t.userId)],
)

// News and changelog entries; the text is per language in post_translations.
export const posts = pgTable(
	'posts',
	{
		id: serial('id').primaryKey(),
		kind: postKindEnum('kind').notNull(),
		slug: text('slug').notNull(),
		coverUrl: text('cover_url'),
		// changelog: the game version or date label shown beside the title, e.g. "0.52.1" (optional)
		version: text('version'),
		published: boolean('published').notNull().default(false),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [
		uniqueIndex('posts_kind_slug_idx').on(t.kind, t.slug),
		index('posts_list_idx').on(t.kind, t.published, t.publishedAt),
	],
)

export const postTranslations = pgTable(
	'post_translations',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => posts.id, { onDelete: 'cascade' }),
		lang: langEnum('lang').notNull(),
		title: text('title').notNull(),
		summary: text('summary').notNull().default(''),
		bodyMd: text('body_md').notNull().default(''),
	},
	(t) => [primaryKey({ columns: [t.postId, t.lang] })],
)

// Single pages edited in the admin: home (the hero text), rules, about.
export const pageKeys = ['home', 'rules', 'about'] as const
export type PageKey = (typeof pageKeys)[number]

export const pages = pgTable('pages', {
	key: text('key').primaryKey(),
	updatedAt: updated(),
})

export const pageTranslations = pgTable(
	'page_translations',
	{
		pageKey: text('page_key')
			.notNull()
			.references(() => pages.key, { onDelete: 'cascade' }),
		lang: langEnum('lang').notNull(),
		title: text('title').notNull().default(''),
		bodyMd: text('body_md').notNull().default(''),
	},
	(t) => [primaryKey({ columns: [t.pageKey, t.lang] })],
)

// The shop's catalogue. Prices in minor units (kopiyky / cents). Buying is not wired yet.
export const products = pgTable('products', {
	id: serial('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	priceMinor: integer('price_minor').notNull().default(0),
	currency: text('currency').notNull().default('UAH'),
	imageUrl: text('image_url'),
	active: boolean('active').notNull().default(false),
	sort: integer('sort').notNull().default(0),
	createdAt: created(),
	updatedAt: updated(),
})

export const productTranslations = pgTable(
	'product_translations',
	{
		productId: integer('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade' }),
		lang: langEnum('lang').notNull(),
		name: text('name').notNull(),
		descriptionMd: text('description_md').notNull().default(''),
	},
	(t) => [primaryKey({ columns: [t.productId, t.lang] })],
)

// Social networks and contacts on the About page and in the footer.
export const linkKinds = ['discord', 'youtube', 'tiktok', 'telegram', 'instagram', 'twitch', 'x', 'email', 'other'] as const
export const links = pgTable('links', {
	id: serial('id').primaryKey(),
	kind: text('kind').notNull(),
	label: text('label').notNull(),
	url: text('url').notNull(),
	sort: integer('sort').notNull().default(0),
	inFooter: boolean('in_footer').notNull().default(true),
})

// What the game told us about a Discord account: characters, faction, holdings (the last answer of the game's site-bridge, src/lib/game-bridge.ts).
// The shape is GameProfile in src/lib/profile.ts.
export const gameProfiles = pgTable('game_profiles', {
	discordId: text('discord_id').primaryKey(),
	data: jsonb('data').notNull(),
	updatedAt: updated(),
})

// Who changed what in the admin.
export const adminAudit = pgTable(
	'admin_audit',
	{
		id: serial('id').primaryKey(),
		userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
		action: text('action').notNull(),
		entity: text('entity').notNull(),
		entityId: text('entity_id'),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index('admin_audit_at_idx').on(t.at)],
)
