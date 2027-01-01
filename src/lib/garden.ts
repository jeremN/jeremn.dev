import { ROUTE_MAP, type Locale } from '../i18n'
import { withBase } from './base'
import type { CollectionEntry } from 'astro:content'
export type Post = CollectionEntry<'blog'>
export const pathFor = (lang: Locale) => (path: string) =>
  withBase((lang === 'fr' ? (ROUTE_MAP[path] ?? path) : path).replace(/\/?$/, '/'))
export const postUrl = (p: Post) => `${pathFor(p.data.lang)('/blog')}${p.id}/`
const topics: Record<string, string> = {
  'learning-go-in-2026': 'Backend',
  'workers-ai-what-the-free-tier-decided': 'Cloudflare',
  'ten-months-of-svelte-5': 'Svelte',
}
export function category(p: Post) {
  const k = p.data.translationKey
  return (
    topics[k] ??
    (k.startsWith('two-years-of-renovate')
      ? 'Renovate'
      : /stryker|contract-tests|who-checks/.test(k)
        ? 'Tests'
        : /from-logs|herdr|best-model/.test(k)
          ? p.data.lang === 'fr'
            ? 'Agents IA'
            : 'AI agents'
          : p.data.tags[0])
  )
}
export function excerpt(p: Post) {
  if (p.data.translationKey === 'from-logs-to-evals')
    return p.data.lang === 'fr'
      ? 'Comment transformer mes sessions de code en tests, comparer le coût des modèles et vérifier que le correcteur automatique dit vrai.'
      : 'How I turn coding sessions into tests, compare model costs and check the automated grader.'
  return p.data.summary || p.data.description
}
export function sorted(a: Post, b: Post) {
  return +b.data.publishedAt - +a.data.publishedAt || a.id.localeCompare(b.id)
}
