import type { Need, Submission } from './validate.ts'

const NEED_LABEL: Record<Need, string> = {
  agentic: 'Agentic engineering',
  fullstack: 'Fullstack development',
  audit: 'Technical audit',
  architecture: 'Architecture advice',
  training: 'Training and workshops',
  other: 'Other request',
}

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// A display name goes between quotes in the `Reply-To` header.
const displayName = (value: string): string => value.replace(/["\\<>]/g, '').trim() || 'Visitor'

export function buildMessage(s: Submission, env: Pick<Env, 'FROM_ADDRESS' | 'CONTACT_TO'>) {
  const need = NEED_LABEL[s.need]
  const rows: [string, string][] = [
    ['Name', s.name],
    ['Email', s.email],
    ['Company', s.company || '(none)'],
    ['Need', need],
    ['Page language', s.lang],
  ]
  return {
    to: env.CONTACT_TO,
    from: { email: env.FROM_ADDRESS, name: 'jeremn.dev contact form' },
    // The answer goes to the visitor, not to the form address.
    replyTo: { email: s.email, name: displayName(s.name) },
    subject: `[jeremn.dev] ${need} · ${s.name}`.slice(0, 200),
    text: `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${s.message}\n`,
    html:
      `<table>${rows.map(([k, v]) => `<tr><th align="left">${k}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</table>` +
      `<p style="white-space:pre-wrap">${escapeHtml(s.message)}</p>`,
  }
}
