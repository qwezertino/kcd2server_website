// Admin helpers: language tabs, Markdown preview, delete confirmation. Everything works without it except the preview.
document.addEventListener('click', async (e) => {
	const tab = e.target.closest('[data-tab]')
	if (tab) {
		const box = tab.closest('[data-tabs]')
		box.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === tab))
		box.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab))
		return
	}
	const prev = e.target.closest('[data-preview]')
	if (prev) {
		const field = prev.closest('.field')
		const out = field.querySelector('.md-preview')
		if (!out.hidden) {
			out.hidden = true
			return
		}
		const body = new URLSearchParams({ md: field.querySelector('textarea').value })
		const res = await fetch('/admin/preview', { method: 'POST', body, credentials: 'same-origin' })
		out.innerHTML = res.ok ? (await res.json()).html : 'Error ' + res.status
		out.hidden = false
	}
})
document.addEventListener('submit', (e) => {
	const msg = e.submitter?.dataset.confirm || e.target.dataset.confirm
	if (msg && !confirm(msg)) e.preventDefault()
})
// a tab whose panel holds an invalid required field opens itself
document.addEventListener(
	'invalid',
	(e) => {
		const panel = e.target.closest('[data-panel]')
		if (panel && panel.hidden) panel.closest('[data-tabs]').querySelector(`[data-tab="${panel.dataset.panel}"]`).click()
	},
	true,
)
