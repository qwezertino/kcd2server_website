import type { Child } from 'hono/jsx'
import { avatarUrl } from '../auth/session'
import { linkKinds } from '../db/schema'
import { formatDate, formatPrice, langs, type Lang } from '../i18n'
import { toKyivInput } from '../lib/time'
import { Logo, type ViewCtx } from './layout'

type Flash = { kind: 'ok' | 'error'; text: string } | null

const sections = [
	{ href: '/admin', key: 'admin.dashboard' },
	{ href: '/admin/posts/news', key: 'admin.news' },
	{ href: '/admin/posts/changelog', key: 'admin.changelog' },
	{ href: '/admin/pages/home', key: 'admin.pages' },
	{ href: '/admin/products', key: 'admin.shop' },
	{ href: '/admin/links', key: 'admin.links' },
	{ href: '/admin/audit', key: 'admin.audit' },
] as const

export function AdminLayout(props: { ctx: ViewCtx; title: string; flash?: Flash; children: Child }) {
	const { ctx } = props
	const { t } = ctx
	const user = ctx.auth.user!
	const active = (href: string) =>
		href === '/admin' ? ctx.path === '/admin' : ctx.path.startsWith(href.replace(/\/home$/, ''))
	return (
		<html lang={ctx.lang}>
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="robots" content="noindex" />
				<title>
					{props.title} · {t('admin.title')}
				</title>
				<link rel="icon" href="/static/img/favicon-64.png" type="image/png" />
				<link rel="stylesheet" href={`/static/css/site.css?v=${ctx.assetVersion}`} />
				<link rel="stylesheet" href={`/static/css/admin.css?v=${ctx.assetVersion}`} />
				<script src={`/static/js/admin.js?v=${ctx.assetVersion}`} defer></script>
			</head>
			<body class="admin">
				<aside class="admin-side">
					<a class="brand" href="/admin">
						<Logo size={32} />
						<span>{t('admin.title')}</span>
					</a>
					<nav>
						{sections.map((s) => (
							<a href={s.href} class={active(s.href) ? 'active' : ''}>
								{t(s.key)}
							</a>
						))}
					</nav>
					<div class="admin-user">
						<img class="avatar" src={avatarUrl(user)} alt="" width="28" height="28" />
						<span>{user.globalName || user.username}</span>
					</div>
					<div class="admin-side-foot">
						{langs.map((l) => (
							<a href={`/admin/lang/${l}?next=${encodeURIComponent(ctx.path)}`} class={l === ctx.lang ? 'active' : ''}>
								{l.toUpperCase()}
							</a>
						))}
						<a href={`/${ctx.lang}`}>{t('admin.toSite')} ↗</a>
					</div>
				</aside>
				<main class="admin-main">
					<h1>{props.title}</h1>
					{props.flash && <div class={`flash flash-${props.flash.kind}`}>{props.flash.text}</div>}
					{props.children}
				</main>
			</body>
		</html>
	)
}

export function Dashboard(props: {
	ctx: ViewCtx
	stats: { users: number; posts: number; profiles: number }
	audit: AuditRow[]
}) {
	const { ctx } = props
	const { t } = ctx
	return (
		<AdminLayout ctx={ctx} title={t('admin.dashboard')}>
			<div class="stats">
				<div class="stat">
					<b>{props.stats.users}</b>
					<span>{t('admin.stats.users')}</span>
				</div>
				<div class="stat">
					<b>{props.stats.posts}</b>
					<span>{t('admin.stats.posts')}</span>
				</div>
				<div class="stat">
					<b>{props.stats.profiles}</b>
					<span>{t('admin.stats.profiles')}</span>
				</div>
			</div>
			<h2>{t('admin.audit')}</h2>
			<AuditTable ctx={ctx} rows={props.audit} />
		</AdminLayout>
	)
}

export type AuditRow = { at: Date; who: string | null; action: string; entity: string; entityId: string | null }

export function AuditTable(props: { ctx: ViewCtx; rows: AuditRow[] }) {
	const { t } = props.ctx
	if (props.rows.length === 0) return <p class="muted">{t('common.empty')}</p>
	return (
		<table class="table">
			<thead>
				<tr>
					<th>{t('admin.when')}</th>
					<th>{t('admin.who')}</th>
					<th>{t('admin.what')}</th>
				</tr>
			</thead>
			<tbody>
				{props.rows.map((r) => (
					<tr>
						<td>{toKyivInput(r.at).replace('T', ' ')}</td>
						<td>{r.who ?? '-'}</td>
						<td>
							{r.action} {r.entity}
							{r.entityId ? ` #${r.entityId}` : ''}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	)
}

export function AdminPage(props: { ctx: ViewCtx; title: string; flash?: Flash; children: Child }) {
	return <AdminLayout {...props} />
}

// ---- posts ----

export type PostRow = {
	id: number
	slug: string
	version: string | null
	published: boolean
	publishedAt: Date | null
	titleUk: string | null
	hasEn: boolean
}

export function PostList(props: { ctx: ViewCtx; kind: 'news' | 'changelog'; rows: PostRow[]; flash?: Flash }) {
	const { ctx, kind } = props
	const { t } = ctx
	return (
		<AdminLayout ctx={ctx} title={t(kind === 'news' ? 'admin.news' : 'admin.changelog')} flash={props.flash}>
			<p>
				<a class="btn btn-primary" href={`/admin/posts/${kind}/new`}>
					+ {t('admin.new')}
				</a>
			</p>
			{props.rows.length === 0 ? (
				<p class="muted">{t('common.empty')}</p>
			) : (
				<table class="table">
					<thead>
						<tr>
							<th>{t('admin.titleField')}</th>
							<th>{t('admin.publishedAt')}</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{props.rows.map((r) => (
							<tr>
								<td>
									<a href={`/admin/posts/${kind}/${r.id}`}>{r.titleUk || r.slug}</a>
									{r.version && <span class="badge">{r.version}</span>}
									{!r.hasEn && <span class="badge badge-muted">uk</span>}
								</td>
								<td>
									{r.published ? formatDate(r.publishedAt, ctx.lang) : <span class="badge badge-muted">{t('admin.draft')}</span>}
								</td>
								<td class="actions">
									{r.published && (
										<a href={`/${ctx.lang}/${kind}/${r.slug}`} target="_blank">
											↗
										</a>
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</AdminLayout>
	)
}

type Tr = Partial<Record<Lang, { title: string; summary: string; bodyMd: string }>>

export type PostForm = {
	id: number | null
	slug: string
	coverUrl: string
	version: string
	published: boolean
	publishedAt: Date | null
	tr: Tr
}

function LangTabs(props: { ctx: ViewCtx; children: (lang: Lang) => Child }) {
	const { t } = props.ctx
	return (
		<div class="lang-tabs" data-tabs>
			<div class="tab-bar" role="tablist">
				{langs.map((l, i) => (
					<button type="button" role="tab" data-tab={l} class={i === 0 ? 'active' : ''}>
						{t(`lang.${l}`)}
					</button>
				))}
			</div>
			{langs.map((l, i) => (
				<div class="tab-panel" data-panel={l} hidden={i !== 0}>
					{l !== 'uk' && <p class="muted small">{t('admin.enOptional')}</p>}
					{props.children(l)}
				</div>
			))}
		</div>
	)
}

function MdField(props: { ctx: ViewCtx; name: string; label: string; value: string; rows?: number }) {
	return (
		<label class="field">
			<span>{props.label}</span>
			<textarea name={props.name} rows={props.rows ?? 14} data-md>
				{props.value}
			</textarea>
			<button type="button" class="btn btn-small" data-preview>
				{props.ctx.t('admin.preview')}
			</button>
			<div class="prose md-preview" hidden></div>
		</label>
	)
}

function DeleteForm(props: { ctx: ViewCtx; action: string }) {
	return (
		<form method="post" action={props.action} class="delete-form" data-confirm={props.ctx.t('admin.deleteConfirm')}>
			<button type="submit" class="btn btn-danger">
				{props.ctx.t('admin.delete')}
			</button>
		</form>
	)
}

export function PostEditor(props: { ctx: ViewCtx; kind: 'news' | 'changelog'; form: PostForm; flash?: Flash }) {
	const { ctx, kind, form } = props
	const { t } = ctx
	const action = form.id ? `/admin/posts/${kind}/${form.id}` : `/admin/posts/${kind}/new`
	return (
		<AdminLayout
			ctx={ctx}
			title={`${t(kind === 'news' ? 'admin.news' : 'admin.changelog')}: ${form.id ? t('admin.edit') : t('admin.new')}`}
			flash={props.flash}
		>
			<form method="post" action={action} class="editor">
				<div class="grid-2">
					<label class="field">
						<span>{t('admin.slug')}</span>
						<input name="slug" value={form.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength={80} />
					</label>
					<label class="field">
						<span>{t('admin.publishedAt')}</span>
						<input type="datetime-local" name="published_at" value={toKyivInput(form.publishedAt)} />
					</label>
					{kind === 'changelog' && (
						<label class="field">
							<span>{t('admin.version')}</span>
							<input name="version" value={form.version} maxlength={40} />
						</label>
					)}
					<label class="field">
						<span>{t('admin.cover')}</span>
						<input name="cover_url" value={form.coverUrl} type="url" />
					</label>
				</div>
				<label class="check">
					<input type="checkbox" name="published" value="1" checked={form.published} />
					<span>{t('admin.published')}</span>
				</label>
				<LangTabs ctx={ctx}>
					{(l) => (
						<>
							<label class="field">
								<span>{t('admin.titleField')}</span>
								<input name={`title_${l}`} value={form.tr[l]?.title ?? ''} maxlength={200} required={l === 'uk'} />
							</label>
							<label class="field">
								<span>{t('admin.summary')}</span>
								<textarea name={`summary_${l}`} rows={2} maxlength={400}>
									{form.tr[l]?.summary ?? ''}
								</textarea>
							</label>
							<MdField ctx={ctx} name={`body_${l}`} label={t('admin.body')} value={form.tr[l]?.bodyMd ?? ''} />
						</>
					)}
				</LangTabs>
				<div class="form-actions">
					<button class="btn btn-primary" type="submit">
						{t('admin.save')}
					</button>
				</div>
			</form>
			{form.id && <DeleteForm ctx={ctx} action={`/admin/posts/${kind}/${form.id}/delete`} />}
		</AdminLayout>
	)
}

// ---- pages ----

export function PageEditor(props: {
	ctx: ViewCtx
	pageKey: string
	keys: readonly string[]
	tr: Partial<Record<Lang, { title: string; bodyMd: string }>>
	flash?: Flash
}) {
	const { ctx } = props
	const { t } = ctx
	return (
		<AdminLayout ctx={ctx} title={t('admin.pages')} flash={props.flash}>
			<div class="subnav">
				{props.keys.map((k) => (
					<a href={`/admin/pages/${k}`} class={k === props.pageKey ? 'active' : ''}>
						{t(`admin.page.${k}` as 'admin.page.home')}
					</a>
				))}
			</div>
			<form method="post" action={`/admin/pages/${props.pageKey}`} class="editor">
				<LangTabs ctx={ctx}>
					{(l) => (
						<>
							<label class="field">
								<span>{t('admin.titleField')}</span>
								<input name={`title_${l}`} value={props.tr[l]?.title ?? ''} maxlength={200} />
							</label>
							<MdField ctx={ctx} name={`body_${l}`} label={t('admin.body')} value={props.tr[l]?.bodyMd ?? ''} rows={22} />
						</>
					)}
				</LangTabs>
				<div class="form-actions">
					<button class="btn btn-primary" type="submit">
						{t('admin.save')}
					</button>
				</div>
			</form>
		</AdminLayout>
	)
}

// ---- products ----

export type ProductForm = {
	id: number | null
	slug: string
	priceMinor: number
	currency: string
	imageUrl: string
	active: boolean
	sort: number
	tr: Partial<Record<Lang, { name: string; descriptionMd: string }>>
}

export function ProductList(props: {
	ctx: ViewCtx
	rows: { id: number; slug: string; name: string | null; priceMinor: number; currency: string; active: boolean; sort: number }[]
	flash?: Flash
}) {
	const { ctx } = props
	const { t } = ctx
	return (
		<AdminLayout ctx={ctx} title={t('admin.shop')} flash={props.flash}>
			<p>
				<a class="btn btn-primary" href="/admin/products/new">
					+ {t('admin.new')}
				</a>
			</p>
			{props.rows.length === 0 ? (
				<p class="muted">{t('common.empty')}</p>
			) : (
				<table class="table">
					<thead>
						<tr>
							<th>{t('admin.name')}</th>
							<th>{t('admin.price')}</th>
							<th>{t('admin.sort')}</th>
						</tr>
					</thead>
					<tbody>
						{props.rows.map((r) => (
							<tr>
								<td>
									<a href={`/admin/products/${r.id}`}>{r.name || r.slug}</a>
									{!r.active && <span class="badge badge-muted">{t('admin.draft')}</span>}
								</td>
								<td>{formatPrice(r.priceMinor, r.currency, ctx.lang)}</td>
								<td>{r.sort}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</AdminLayout>
	)
}

export function ProductEditor(props: { ctx: ViewCtx; form: ProductForm; flash?: Flash }) {
	const { ctx, form } = props
	const { t } = ctx
	const action = form.id ? `/admin/products/${form.id}` : '/admin/products/new'
	return (
		<AdminLayout ctx={ctx} title={`${t('admin.shop')}: ${form.id ? t('admin.edit') : t('admin.new')}`} flash={props.flash}>
			<form method="post" action={action} class="editor">
				<div class="grid-2">
					<label class="field">
						<span>{t('admin.slug')}</span>
						<input name="slug" value={form.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength={80} />
					</label>
					<label class="field">
						<span>{t('admin.image')}</span>
						<input name="image_url" value={form.imageUrl} type="url" />
					</label>
					<label class="field">
						<span>{t('admin.price')}</span>
						<input name="price" value={(form.priceMinor / 100).toFixed(2)} inputmode="decimal" pattern="\d+([.,]\d{1,2})?" />
					</label>
					<label class="field">
						<span>{t('admin.currency')}</span>
						<select name="currency">
							{['UAH', 'EUR', 'USD'].map((c) => (
								<option value={c} selected={c === form.currency}>
									{c}
								</option>
							))}
						</select>
					</label>
					<label class="field">
						<span>{t('admin.sort')}</span>
						<input name="sort" type="number" value={String(form.sort)} />
					</label>
				</div>
				<label class="check">
					<input type="checkbox" name="active" value="1" checked={form.active} />
					<span>{t('admin.active')}</span>
				</label>
				<LangTabs ctx={ctx}>
					{(l) => (
						<>
							<label class="field">
								<span>{t('admin.name')}</span>
								<input name={`name_${l}`} value={form.tr[l]?.name ?? ''} maxlength={120} required={l === 'uk'} />
							</label>
							<MdField ctx={ctx} name={`description_${l}`} label={t('admin.description')} value={form.tr[l]?.descriptionMd ?? ''} rows={8} />
						</>
					)}
				</LangTabs>
				<div class="form-actions">
					<button class="btn btn-primary" type="submit">
						{t('admin.save')}
					</button>
				</div>
			</form>
			{form.id && <DeleteForm ctx={ctx} action={`/admin/products/${form.id}/delete`} />}
		</AdminLayout>
	)
}

// ---- links ----

export function LinksEditor(props: {
	ctx: ViewCtx
	rows: { id: number; kind: string; label: string; url: string; sort: number; inFooter: boolean }[]
	flash?: Flash
}) {
	const { ctx } = props
	const { t } = ctx
	const Row = (r: { id: number | null; kind: string; label: string; url: string; sort: number; inFooter: boolean }) => (
		<form method="post" action={r.id ? `/admin/links/${r.id}` : '/admin/links/new'} class="link-row">
			<select name="kind" aria-label={t('admin.kind')}>
				{linkKinds.map((k) => (
					<option value={k} selected={k === r.kind}>
						{k}
					</option>
				))}
			</select>
			<input name="label" value={r.label} placeholder={t('admin.label')} maxlength={60} required />
			<input name="url" value={r.url} placeholder="https://" maxlength={300} required />
			<input name="sort" type="number" value={String(r.sort)} aria-label={t('admin.sort')} class="narrow" />
			<label class="check">
				<input type="checkbox" name="in_footer" value="1" checked={r.inFooter} />
				<span>{t('admin.inFooter')}</span>
			</label>
			<button class="btn btn-small btn-primary" type="submit">
				{r.id ? t('admin.save') : `+ ${t('admin.new')}`}
			</button>
			{r.id && (
				<button
					class="btn btn-small btn-danger"
					type="submit"
					formaction={`/admin/links/${r.id}/delete`}
					data-confirm={t('admin.deleteConfirm')}
				>
					{t('admin.delete')}
				</button>
			)}
		</form>
	)
	return (
		<AdminLayout ctx={ctx} title={t('admin.links')} flash={props.flash}>
			<div class="links-editor">
				{props.rows.map((r) => (
					<Row {...r} />
				))}
				<Row id={null} kind="discord" label="" url="" sort={(props.rows.at(-1)?.sort ?? 0) + 10} inFooter={true} />
			</div>
		</AdminLayout>
	)
}
