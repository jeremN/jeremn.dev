import './disclosures'

const root = document.documentElement
const scheme = matchMedia('(prefers-color-scheme: dark)')
const theme = document.querySelector<HTMLButtonElement>('#theme-toggle')!
function syncTheme() {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : scheme.matches
  theme.setAttribute('aria-pressed', String(dark))
  document
    .querySelectorAll<HTMLSourceElement>('source[data-night]')
    .forEach((s) => (s.media = dark ? 'all' : 'not all'))
  document.querySelector<HTMLMetaElement>('#theme-color')!.content = dark ? '#101A26' : '#FCFCFA'
}
theme.hidden = false
syncTheme()
function restoreTheme() {
  let saved = null
  try {
    saved = localStorage.getItem('theme')
  } catch {}
  root.dataset.theme = saved === 'dark' || saved === 'light' ? saved : scheme.matches ? 'dark' : 'light'
  syncTheme()
}
scheme.addEventListener('change', restoreTheme)
window.addEventListener('storage', (e) => {
  if (e.key === 'theme') restoreTheme()
})
theme.onclick = () => {
  root.dataset.theme = theme.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', root.dataset.theme)
  } catch {}
  syncTheme()
}
const menu = document.querySelector<HTMLButtonElement>('#menu-open')!
const nav = document.getElementById('navigation')!
const header = document.getElementById('site-header')!
const behind = document.querySelectorAll<HTMLElement>('.skip, main, body > footer')
const mobile = matchMedia('(max-width:719px)')
function show(open = false) {
  menu.hidden = !mobile.matches
  menu.setAttribute('aria-expanded', String(open))
  menu.setAttribute('aria-label', (open ? menu.dataset.close : menu.dataset.open)!)
  nav.inert = mobile.matches && !open
  // The open menu covers the page: keep focus out of what it hides.
  behind.forEach((el) => (el.inert = mobile.matches && open))
  // The header scrolls with the page, so the panel height starts from where the header ends now.
  if (open) nav.style.setProperty('--menu-top', `${header.getBoundingClientRect().bottom}px`)
}
show()
mobile.addEventListener('change', () => {
  nav.removeAttribute('data-interactive')
  show()
})
menu.onclick = () => {
  nav.setAttribute('data-interactive', '')
  show(nav.inert)
}
document.addEventListener(
  'keydown',
  (e) => {
    root.classList.add('keyboard')
    if (e.key === 'Escape' && mobile.matches && !nav.inert) {
      show()
      menu.focus()
    }
  },
  true,
)
document.addEventListener('pointerdown', () => root.classList.remove('keyboard'), true)
window.addEventListener('pageswap', (event) => {
  if (root.classList.contains('keyboard') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ;(event as Event & { viewTransition?: ViewTransition | null }).viewTransition?.skipTransition()
  }
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    show()
    restoreTheme()
  }
})
export {}
