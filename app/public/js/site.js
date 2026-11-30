// Dropdowns (<details class="menu">) close on a click elsewhere or Escape.
document.addEventListener('click', (e) => {
	document.querySelectorAll('details.menu[open]').forEach((d) => {
		if (!d.contains(e.target)) d.removeAttribute('open')
	})
})
document.addEventListener('keydown', (e) => {
	if (e.key === 'Escape') document.querySelectorAll('details.menu[open]').forEach((d) => d.removeAttribute('open'))
})
