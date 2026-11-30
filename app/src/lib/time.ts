// The admin's date fields are Kyiv wall-clock time ("2026-12-01T18:00"), stored as UTC.
const TZ = 'Europe/Kyiv'

function kyivParts(d: Date) {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone: TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(d)
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
	return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), min: get('minute') }
}

export function toKyivInput(d: Date | null | undefined): string {
	if (!d) return ''
	const p = kyivParts(d)
	return `${p.y}-${p.m}-${p.d}T${p.h}:${p.min}`
}

export function fromKyivInput(s: string | undefined | null): Date | null {
	const m = (s ?? '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
	if (!m) return null
	const asUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!)
	const p = kyivParts(new Date(asUtc))
	const shown = Date.UTC(+p.y, +p.m - 1, +p.d, +p.h, +p.min)
	return new Date(asUtc - (shown - asUtc))
}
