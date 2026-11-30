import { Marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

const marked = new Marked({ gfm: true, breaks: true, async: false })

// Markdown from the admin -> HTML that is safe to put in a page: no scripts, no event attributes, no foreign frames;
// links outside the site open in a new tab without the referrer.
export function renderMarkdown(md: string): string {
	const html = marked.parse(md ?? '') as string
	return sanitizeHtml(html, {
		allowedTags: [
			'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr', 'blockquote', 'ul', 'ol', 'li', 'strong', 'em', 'del', 's', 'code', 'pre',
			'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption',
		],
		allowedAttributes: {
			a: ['href', 'title', 'target', 'rel'],
			img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
			th: ['align'],
			td: ['align'],
		},
		allowedSchemes: ['http', 'https', 'mailto'],
		allowedSchemesByTag: { img: ['https', 'http'] },
		transformTags: {
			a: (tag, attribs) => {
				const href = attribs.href ?? ''
				const external = /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?iron-crown-rp\.com/i.test(href)
				return {
					tagName: 'a',
					attribs: external ? { ...attribs, target: '_blank', rel: 'noopener noreferrer' } : attribs,
				}
			},
			img: (tag, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy' } }),
		},
	})
}

// A plain one-line excerpt for cards when a post has no summary.
export function excerpt(md: string, max = 220): string {
	const text = sanitizeHtml(marked.parse(md ?? '') as string, { allowedTags: [], allowedAttributes: {} })
		.replace(/\s+/g, ' ')
		.trim()
	return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text
}
