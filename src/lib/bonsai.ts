// The hero illustration stays the content of the page. This gate decides, with
// no 3D code loaded, if and when the device gets the living model on top of it.
// Three.js and the model come only through the dynamic import at the end.

const KEY = 'bonsai'
const desktop = matchMedia('(min-width: 720px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

type Connection = { saveData?: boolean; effectiveType?: string }
type Hints = Navigator & { connection?: Connection; deviceMemory?: number }

/** `on` and `off` in localStorage override the device checks. The tests use
 *  `on`: a headless browser draws with a software renderer. */
function override(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function capable(): boolean {
  const nav = navigator as Hints
  if (nav.connection?.saveData) return false
  if (/(^|-)[23]g$/.test(nav.connection?.effectiveType ?? '')) return false
  if ((nav.deviceMemory ?? 8) < 4) return false
  if ((nav.hardwareConcurrency ?? 8) < 4) return false
  if (!('DecompressionStream' in window)) return false
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software/i.test(renderer)
}

function eligible(): boolean {
  // Under 720 px the page hides the illustration: there is nothing to replace.
  if (!desktop.matches || reduced.matches) return false
  const forced = override()
  if (forced === 'off') return false
  return forced === 'on' || capable()
}

const idle = (run: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2500 }) : setTimeout(run, 600)

export function bonsai(picture: HTMLElement) {
  const assets = picture.dataset.bonsai
  if (!assets) return
  let started = false
  const start = () => {
    if (started || !eligible()) return
    started = true
    import('./bonsai-scene')
      .then((scene) => scene.mount(picture, assets))
      .catch(() => picture.classList.remove('is-live'))
  }
  // Three conditions, in this order: the page has finished, the illustration
  // is on screen, and a person has done something. A visit that ends with no
  // gesture (a robot, a tab opened in the background) downloads nothing.
  const GESTURES = ['pointermove', 'pointerdown', 'keydown', 'scroll'] as const
  const options = { passive: true, capture: true } as const
  const onGesture = () => {
    for (const type of GESTURES) window.removeEventListener(type, onGesture, options)
    idle(start)
  }
  const arm = () => {
    for (const type of GESTURES) window.addEventListener(type, onGesture, options)
  }
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return
    seen.disconnect()
    if (document.readyState === 'complete') arm()
    else window.addEventListener('load', arm, { once: true })
  })
  seen.observe(picture)
  desktop.addEventListener('change', () => {
    if (desktop.matches && !started) arm()
  })
}
