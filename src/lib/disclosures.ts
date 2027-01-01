// Keep <details> native for keyboard input, deep links, search and no-JS use.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const running = new Map<HTMLDetailsElement, Animation>()

function settle(panel: HTMLDetailsElement) {
  running.get(panel)?.cancel()
  running.delete(panel)
  panel.open = panel.dataset.disclosure === 'opening'
  delete panel.dataset.disclosure
}

function finishAll() {
  running.forEach((_, panel) => settle(panel))
}

for (const panel of document.querySelectorAll<HTMLDetailsElement>('main details')) {
  const summary = panel.querySelector('summary')
  if (!summary) continue
  summary.addEventListener('click', (event) => {
    if (!event.detail || reduced.matches || event.defaultPrevented) return
    event.preventDefault()
    const opening = !panel.open || panel.dataset.disclosure === 'closing'
    const start = panel.getBoundingClientRect().height
    running.get(panel)?.cancel()
    panel.dataset.disclosure = opening ? 'opening' : 'closing'
    // Measure both intrinsic states so padding, borders and wrapping are included.
    panel.open = opening
    const end = panel.getBoundingClientRect().height
    panel.open = true
    const motion = panel.animate([{ height: `${start}px` }, { height: `${end}px` }], {
      duration: opening ? 180 : 150,
      easing: getComputedStyle(panel).getPropertyValue('--ease').trim(),
      fill: 'forwards',
    })
    running.set(panel, motion)
    motion.onfinish = () => {
      if (running.get(panel) === motion) settle(panel)
    }
  })
}

document.addEventListener('keydown', finishAll, true)
reduced.addEventListener('change', finishAll)
export {}
