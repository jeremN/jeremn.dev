const article = document.querySelector<HTMLElement>('article.prose')!
const labels = article.dataset
const diagram = document.querySelector<HTMLTemplateElement>('#eval-flow')
if (diagram) {
  // The diagram closes the section it illustrates: it goes before the next h2.
  let next = article.querySelector('h2[id^="des-tâches"],h2[id^="tasks-mined"]')?.nextElementSibling
  while (next && next.tagName !== 'H2') next = next.nextElementSibling
  next?.before(diagram.content.cloneNode(true))
}
// Only add tab stops when an element actually needs horizontal scrolling.
const scrollAreas = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (!(target instanceof HTMLElement)) continue
    if (target.scrollWidth > target.clientWidth) target.tabIndex = 0
    else target.removeAttribute('tabindex')
  }
})
for (const pre of article.querySelectorAll('pre')) {
  scrollAreas.observe(pre)
  const figure = document.createElement('figure'),
    head = document.createElement('div'),
    button = document.createElement('button')
  figure.className = 'code-block'
  head.className = 'code-block__head'
  button.className = 'code-block__copy'
  button.textContent = labels.copy!
  button.setAttribute('aria-live', 'polite')
  let timer = 0
  button.onclick = async () => {
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(pre.innerText)
      button.textContent = labels.copied!
    } catch {
      const selection = window.getSelection()
      selection?.selectAllChildren(pre)
      button.textContent = labels.copyFailed!
    }
    timer = window.setTimeout(() => (button.textContent = labels.copy!), 1600)
  }
  const names: Record<string, string> = {
    ts: 'TypeScript',
    js: 'JavaScript',
    json: 'JSON',
    jsonc: 'JSON',
    yaml: 'YAML',
    sql: 'SQL',
    go: 'Go',
    svelte: 'Svelte',
    md: 'Markdown',
    sh: 'Shell',
    bash: 'Shell',
    shell: 'Shell',
  }
  const language = pre.dataset.language || ''
  head.append(names[language] || language.toUpperCase() || 'Code', button)
  pre.replaceWith(figure)
  figure.append(head, pre)
}
for (const table of article.querySelectorAll('table')) {
  const wrap = document.createElement('div')
  wrap.className = 'scroll-table'
  table.replaceWith(wrap)
  wrap.append(table)
  scrollAreas.observe(wrap)
  // Right-align the columns that only hold short figures, like the mockup's tables.
  const rows = [...table.querySelectorAll('tbody tr')]
  const width = table.querySelector('tr')?.children.length ?? 0
  for (let column = 1; column < width; column++) {
    const cells = rows.map((row) => row.children[column])
    const figures = cells.length > 0 && cells.every((cell) => /^[+\-−~≈<>]?\s?\d[^\n]{0,13}$/.test(cell?.textContent?.trim() ?? ''))
    if (!figures) continue
    for (const row of table.querySelectorAll('tr')) row.children[column]?.classList.add('num')
  }
}
for (const heading of article.querySelectorAll('h2[id],h3[id]')) {
  const link = document.createElement('a')
  link.href = '#' + heading.id
  link.setAttribute('aria-label', `${labels.headingAnchor} ${heading.textContent}`)
  link.textContent = '#'
  link.className = 'heading-anchor'
  heading.append(link)
}
const items = Array.from(document.querySelectorAll<HTMLAnchorElement>('.toc a')).map((link) => ({
  link,
  target: document.getElementById(decodeURIComponent(link.hash.slice(1))),
}))
let current: HTMLAnchorElement | undefined
const nav = document.querySelector<HTMLElement>('.toc')
function track() {
  let next = items[0]?.link
  for (const { link, target } of items) if (target && target.getBoundingClientRect().top <= 124) next = link
  if (!next || current === next) return
  current?.removeAttribute('aria-current')
  next.setAttribute('aria-current', 'location')
  current = next
  // Keep the active item in view on short screens without scrolling the article.
  if (nav && nav.scrollHeight > nav.clientHeight && !nav.matches(':focus-within')) {
    const top = next.offsetTop
    if (top < nav.scrollTop) nav.scrollTop = top
    else if (top + next.offsetHeight > nav.scrollTop + nav.clientHeight)
      nav.scrollTop = top + next.offsetHeight - nav.clientHeight
  }
}
let queued = false
function scheduleTrack() {
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    track()
  })
}
track()
window.addEventListener('scroll', scheduleTrack, { passive: true })
window.addEventListener('resize', scheduleTrack)
window.addEventListener('pageshow', scheduleTrack)
new ResizeObserver(scheduleTrack).observe(article)
const compact = document.querySelector<HTMLDetailsElement>('.toc-small')
compact?.querySelectorAll('a').forEach(
  (a) =>
    (a.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      compact.open = false
      const destination = document.getElementById(decodeURIComponent(a.hash.slice(1)))
      if (destination) {
        destination.tabIndex = -1
        destination.focus({ preventScroll: true })
      }
    }),
)
export {}
