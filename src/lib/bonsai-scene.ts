// The living bonsai of the home page. Loaded on demand by `bonsai.ts`, never
// from the static HTML. Ported from the design prototype: the needles bend
// under the pointer, the tree turns when dragged, a click sends a pulse along
// the copper tracks.

import {
  Box3,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OrthographicCamera,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// The model was framed against the gouache with a half-height of 2.9 on a
// picture enlarged 1.37931 times. The canvas here covers the whole picture, so
// the camera sees 2.9 × 1.37931 units: same alignment, and room for the sway.
const HALF = 2.9 * 1.37931
const MAX_TURN = 30
const PULSE_MS = 1450

type Shader = Parameters<MeshBasicMaterial['onBeforeCompile']>[0]
type Branch = {
  node: Object3D
  brush?: Object3D
  phase: number
  home: Vector3
  bend: Vector2
  velocity: Vector2
  center: Vector3
  rx: number
  ry: number
}
type Painted = { paint: MeshBasicMaterial; day: Texture | null; night: 'shade' | 'needles' | null }

export async function mount(picture: HTMLElement, assets: string) {
  const host = picture.parentElement
  const image = picture.querySelector('img')
  if (!host || !image) return

  const canvas = document.createElement('canvas')
  canvas.className = 'bonsai-live'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) return

  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  renderer.setClearColor(0, 0)
  const scene = new Scene()
  const camera = new OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.05, 30)
  camera.position.z = 12

  const pulse = { value: -1 }
  const sideLight = { value: 0 }
  // The painted light stays as it is at rest. Only the faces that a rotation
  // reveals pick up the raking light.
  const rake = (shader: Shader) => {
    shader.uniforms.uSide = sideLight
    shader.vertexShader =
      'varying vec3 vSculptNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vSculptNormal=normalMatrix*normal;',
      )
    shader.fragmentShader =
      'uniform float uSide; varying vec3 vSculptNormal;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec3 n=normalize(vSculptNormal);
      float slope=dot(n,normalize(vec3(-.6,.8,.45)));
      float raised=smoothstep(.22,.96,slope);
      diffuseColor.rgb *= 1.+uSide*(.34*raised-.12);
      diffuseColor.rgb += uSide*raised*vec3(.012,.009,.005);`,
      )
  }
  const copper = (shader: Shader) => {
    shader.uniforms.uPulse = pulse
    shader.fragmentShader =
      'uniform float uPulse;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
    float pos=(vMapUv.x-.3)/.47;
    float flash=1.-smoothstep(.0,.115,abs(pos-(uPulse*1.35-.16)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.75,.28),flash*.84);`,
      )
  }

  // The host does not compress a `.glb`. The file is stored gzipped and the
  // browser inflates it: 300 KB less on the wire. A server that declares the
  // encoding inflates it first, so look at the bytes before inflating.
  const response = await fetch(`${assets}/bonsai.glb.gz`, { priority: 'low' } as RequestInit)
  if (!response.ok) throw new Error(`bonsai: ${response.status}`)
  let bytes = await response.arrayBuffer()
  const [first, second] = new Uint8Array(bytes, 0, 2)
  if (first === 0x1f && second === 0x8b)
    bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, `${assets}/`)
  const model = asset.scene
  const branches: Branch[] = []
  const painted: Painted[] = []
  model.traverse((o) => {
    if (o.name.startsWith('Ramure_'))
      branches.push({
        node: o,
        brush: o.children.find((c) => c.name.startsWith('Touches')),
        phase: Number(o.userData.branche) * 2.41,
        home: o.position.clone(),
        bend: new Vector2(),
        velocity: new Vector2(),
        center: new Vector3(),
        rx: 1,
        ry: 1,
      })
    if (!(o instanceof Mesh)) return
    const source = o.material as MeshBasicMaterial
    const foliage = source.name.startsWith('Aiguilles')
    const moss = source.name.startsWith('Mousse')
    const paint = new MeshBasicMaterial({
      map: source.map,
      side: moss ? DoubleSide : FrontSide,
      transparent: moss || foliage,
      alphaTest: 0.035,
      depthWrite: true,
    })
    if (o.name.startsWith('Cuivre') || o.name.startsWith('Résistances')) paint.onBeforeCompile = copper
    else if (!moss) paint.onBeforeCompile = rake
    if (moss) o.renderOrder = -2
    painted.push({ paint, day: source.map, night: moss ? 'shade' : foliage ? 'needles' : null })
    o.material = paint
  })
  scene.add(model)
  model.updateMatrixWorld(true)
  for (const b of branches) {
    const box = new Box3().setFromObject(b.node, true)
    const size = box.getSize(new Vector3())
    box.getCenter(b.center)
    b.rx = 0.26 + size.x * 0.54
    b.ry = 0.22 + size.y * 0.53
  }

  const render = () => renderer.render(scene, camera)

  // Night: the moss and the needles have their own painted maps. They load on
  // the first dark render only.
  const root = document.documentElement
  const isDark = () => root.dataset.theme === 'dark'
  let night: Promise<Record<'shade' | 'needles', Texture>> | null = null
  const loadNight = () =>
    (night ??= Promise.all(
      ['ombre-nuit', 'aiguilles-nuit'].map((name) => new TextureLoader().loadAsync(`${assets}/${name}.webp`)),
    ).then(([shade, needles]) => {
      for (const tex of [shade, needles]) {
        tex.flipY = false
        tex.colorSpace = SRGBColorSpace
      }
      return { shade, needles }
    }))
  async function paintTheme() {
    const dark = isDark()
    const maps = dark ? await loadNight() : null
    if (dark !== isDark()) return
    for (const p of painted) if (p.night) p.paint.map = maps ? maps[p.night] : p.day
    render()
  }

  // The tree turns on the normal of the circuit board, not on the vertical
  // axis of the screen.
  const up = new Vector3(0, 1.77, 1).normalize()
  const centre = new Vector3(0.26, -1.05, 0.0885)
  let yaw = 0
  function rotate(deg: number) {
    yaw = MathUtils.clamp(deg, -MAX_TURN, MAX_TURN)
    model.quaternion.setFromAxisAngle(up, MathUtils.degToRad(yaw))
    model.position.copy(centre).applyQuaternion(model.quaternion).negate().add(centre)
    sideLight.value = Math.min(1, Math.abs(yaw) / 27)
    render()
  }

  // The canvas sits on the square that the picture occupies, page transform
  // included.
  function place() {
    const box = image!.getBoundingClientRect()
    const origin = host!.getBoundingClientRect()
    const side = Math.min(box.width, box.height)
    if (!side) return
    canvas.style.width = canvas.style.height = `${side}px`
    canvas.style.left = `${box.left + (box.width - side) / 2 - origin.left}px`
    canvas.style.top = `${box.top + (box.height - side) / 2 - origin.top}px`
    renderer.setSize(Math.round(side), Math.round(side), false)
    render()
  }

  const touchOnly = matchMedia('(any-hover: none)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const offset = new Vector3()
  const inverse = new Quaternion()
  let inView = true
  let alive = true
  let frame = 0
  let last = 0
  let time = 0
  let slow = 0
  let counted = 0

  function sway(b: Branch) {
    const { x, y } = b.bend
    // The gesture is in screen space. The tree may be turned.
    offset.set(x, y, 0).applyQuaternion(inverse)
    b.node.position.copy(b.home).add(offset)
    b.node.rotation.set(-y * 0.48, x * 0.46, -x * 0.72 + y * 0.22)
    if (b.brush) b.brush.rotation.z = -(x + 0.065 * b.velocity.x) * 0.46 + y * 0.32
  }
  function loop(now: number) {
    frame = 0
    const dt = Math.min(0.064, (now - last) / 1000)
    if (dt < 0.015) {
      frame = requestAnimationFrame(loop)
      return
    }
    // A device that cannot hold 30 frames a second goes back to the picture.
    if (counted < 60) {
      counted++
      if (now - last > 40) slow++
      if (counted === 60 && slow > 30) return stop()
    }
    last = now
    time += dt
    inverse.copy(model.quaternion).invert()
    let active = touchOnly.matches
    for (const b of branches) {
      const freq = 12 + 2 * Math.cos(b.phase)
      // No pointer to make a breeze on a touch screen: a slow wind replaces it.
      const goal = touchOnly.matches
        ? 0.043 * Math.sin(time * 1.9 + b.phase * 0.08) + 0.014 * Math.sin(time * 3 + b.phase)
        : 0
      const steps = Math.ceil(dt / 0.008)
      const h = dt / steps
      for (let i = 0; i < steps; i++) {
        b.velocity.multiplyScalar(Math.exp(-1.16 * freq * h)).addScaledVector(b.bend, -freq * freq * h)
        b.velocity.x += goal * freq * freq * h
        b.bend.addScaledVector(b.velocity, h).clampLength(0, 0.098)
      }
      if (b.bend.lengthSq() + b.velocity.lengthSq() * 0.006 > 0.00000025) active = true
      else {
        b.bend.set(0, 0)
        b.velocity.set(0, 0)
      }
      sway(b)
    }
    render()
    if (active) frame = requestAnimationFrame(loop)
  }
  const awake = () => alive && inView && !document.hidden && !reduced.matches
  function wake() {
    if (frame || !awake()) return
    last = performance.now()
    frame = requestAnimationFrame(loop)
  }
  function playback() {
    cancelAnimationFrame(frame)
    frame = 0
    hover = null
    if (touchOnly.matches || branches.some((b) => b.bend.lengthSq() || b.velocity.lengthSq())) wake()
  }

  let pulseFrame = 0
  function firePulse() {
    cancelAnimationFrame(pulseFrame)
    const began = performance.now()
    const step = (now: number) => {
      const t = (now - began) / PULSE_MS
      pulse.value = t < 1 && awake() ? t : -1
      render()
      if (pulse.value >= 0) pulseFrame = requestAnimationFrame(step)
    }
    pulseFrame = requestAnimationFrame(step)
  }

  let turning = 0
  function turnTo(target: number) {
    cancelAnimationFrame(turning)
    const from = yaw
    const began = performance.now()
    const step = (now: number) => {
      const t = MathUtils.clamp((now - began) / 420, 0, 1)
      rotate(from + (target - from) * (1 - (1 - t) ** 3))
      if (t < 1 && alive) turning = requestAnimationFrame(step)
    }
    turning = requestAnimationFrame(step)
  }

  let drag: { start: number; from: number; moved: boolean } | null = null
  let hover: { x: number; y: number; t: number } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    cancelAnimationFrame(turning)
    hover = null
    drag = { start: e.clientX, from: yaw, moved: false }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.start
      if (Math.abs(dx) > 4) drag.moved = true
      rotate(drag.from + (dx * 2 * MAX_TURN * (HALF / 2.9)) / canvas.clientWidth)
      return
    }
    if (e.pointerType !== 'mouse' || e.buttons || !awake()) return
    const r = canvas.getBoundingClientRect()
    const prev = hover
    hover = {
      x: 2 * HALF * ((e.clientX - r.left) / r.width - 0.5),
      y: 2 * HALF * (0.5 - (e.clientY - r.top) / r.height),
      t: e.timeStamp,
    }
    if (!prev) return
    const dx = hover.x - prev.x
    const dy = hover.y - prev.y
    const len = Math.hypot(dx, dy)
    if (len < 0.001) return
    const speed = (len * 1000) / Math.max(4, Math.min(60, hover.t - prev.t))
    // Integrate along the path: a fast sweep between two events still reaches
    // the needles.
    const steps = Math.ceil(len / 0.15)
    const strength = (0.25 + (1.5 * speed) / (speed + 5)) / steps
    for (const b of branches) {
      const p = offset.copy(b.center).applyMatrix4(model.matrixWorld)
      let force = 0
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps
        const d = ((prev.x + t * dx - p.x) / b.rx) ** 2 + ((prev.y + t * dy - p.y) / b.ry) ** 2
        if (d < 4) force += Math.exp(-1.45 * d)
      }
      if (force < 0.01) continue
      b.velocity.x += dx * strength * force
      b.velocity.y += dy * strength * force * 0.78
      b.velocity.clampLength(0, 2.1)
      wake()
    }
  })
  canvas.addEventListener('lostpointercapture', () => {
    if (!drag) return
    const { moved } = drag
    drag = null
    // The gouache is the view of rest: the tree comes back to it.
    if (moved) turnTo(0)
    else firePulse()
  })
  canvas.addEventListener('pointerleave', () => (hover = null))

  const watchers: (() => void)[] = []
  function stop() {
    if (!alive) return
    alive = false
    cancelAnimationFrame(frame)
    cancelAnimationFrame(pulseFrame)
    cancelAnimationFrame(turning)
    for (const off of watchers) off()
    picture.classList.remove('is-live')
    canvas.remove()
    renderer.dispose()
  }

  const view = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    playback()
  })
  const size = new ResizeObserver(place)
  const themed = new MutationObserver(() => void paintTheme().catch(stop))
  const onVisibility = () => playback()
  const onMotion = () => reduced.matches && stop()
  view.observe(canvas)
  size.observe(picture)
  size.observe(host)
  themed.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('resize', place)
  reduced.addEventListener('change', onMotion)
  canvas.addEventListener('webglcontextlost', stop)
  watchers.push(
    () => view.disconnect(),
    () => size.disconnect(),
    () => themed.disconnect(),
    () => document.removeEventListener('visibilitychange', onVisibility),
    () => window.removeEventListener('resize', place),
    () => reduced.removeEventListener('change', onMotion),
  )

  host.append(canvas)
  rotate(0)
  try {
    await paintTheme()
  } catch (error) {
    stop()
    throw error
  }
  place()
  // Two frames: the model is drawn before the picture under it fades out.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!alive) return
      picture.classList.add('is-live')
      playback()
    }),
  )
}
