import * as T from 'three'
import { SoftwareRenderer } from './software'
import { villa } from './villa'
export type Mode = 'view' | 'floors' | 'xray' | 'walk' | 'light' | 'items' | 'drawing'
export type Settings = {
  mode: Mode
  night: boolean
  changed: boolean
  floor: number
  project: number
  hero: boolean
  paused: boolean
}
export type Control = {
  reset: () => void
  scale: (v: number) => void
  turn: (v: number) => void
  step: (key: string, down: boolean) => void
  dispose: () => void
}
const clamp = T.MathUtils.clamp,
  smooth = T.MathUtils.smoothstep
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function release(root: T.Object3D) {
  root.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.geometry.dispose()
      for (const mat of [m.material].flat()) {
        mat.map?.dispose()
        mat.dispose()
      }
      if (m instanceof T.InstancedMesh) m.dispose()
    }
  })
}
export function start(
  canvas: HTMLCanvasElement,
  get: () => Settings,
  ready: (show: boolean) => void,
  failed: () => void,
  toggle: () => void,
): Control {
  const compact = innerWidth < 760 || navigator.hardwareConcurrency <= 4
  const params = { alpha: true, antialias: true, powerPreference: 'low-power' } as const
  const gl = canvas.getContext('webgl2', params) as WebGL2RenderingContext | null,
    software = !gl
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, ...params })
    : new SoftwareRenderer(canvas)
  let interacted = false,
    showModel = !software || !get().hero
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(20, 1, 0.025, 135)
  const hemi = new T.HemisphereLight(0xfffcfa, 0xb7cbea, 1.56),
    sun = new T.DirectionalLight(0xfff9f2, 1.7)
  sun.position.set(-5, 9, 5)
  const rim = new T.DirectionalLight(0xcbeaff, 1.84)
  rim.position.set(6, 3, -4)
  const house = villa(get().project)
  const { root, lower, upper, cover, glass, frame, screen, lamp, upLight, pillow } = house
  scene.add(hemi, sun, rim, root)
  let removed = false,
    active = true,
    draw = true,
    token = 0,
    frames = 0,
    ratio = Math.min(devicePixelRatio, compact ? 1.42 : 1.9)
  let yaw = 0,
    tilt = -0.158,
    targetYaw = 0,
    targetTilt = tilt,
    zoom = 1,
    distance = 1,
    hold = 0,
    hoverX = 0,
    hoverY = 0
  let insideYaw = 0,
    insideTilt = 0,
    progress = 0,
    last = 0,
    elapsed = 0,
    previous = '',
    first = true
  let px = 0,
    pz = 1.89,
    lookX = 0,
    lookY = -0.1,
    split = 0,
    fade = 0,
    night = 0
  let replacement: T.Object3D | undefined
  const external = import.meta.env.VITE_MODEL_URL
  if (external && get().hero && gl)
    import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
      new GLTFLoader().load(
        external,
        (asset) => {
          if (removed) {
            release(asset.scene)
            return
          }
          const bounds = new T.Box3().setFromObject(asset.scene),
            s = 11.8 / bounds.getSize(new T.Vector3()).x
          asset.scene.scale.multiplyScalar(s)
          asset.scene.position.addScaledVector(bounds.getCenter(new T.Vector3()), -s)
          replacement = asset.scene
          replacement.userData.centerY = replacement.position.y
          scene.add(replacement)
          draw = true
        },
        undefined,
        () => console.warn('Модель недоступна, используется демо-вилла.'),
      )
    })
  const sky = new T.TextureLoader().load('./images/sky.webp', (tex) => {
    if (removed) {
      tex.dispose()
      return
    }
    tex.colorSpace = T.SRGBColorSpace
    tex.mapping = T.EquirectangularReflectionMapping
    scene.environment = tex
    draw = true
  })
  const wire = new T.MeshBasicMaterial({
    color: '#197596',
    wireframe: true,
    transparent: true,
    opacity: 0.44,
  })
  const original = pillow.color.clone()
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    draw = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const io = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting
    draw = true
  })
  io.observe(canvas)
  const keys = new Set<string>(),
    pointers = new Map<number, [number, number]>()
  const step = (key: string, down: boolean) => {
    if (down) keys.add(key)
    else keys.delete(key)
    draw = true
  }
  const key = (e: KeyboardEvent) => {
    if (
      !['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
        e.code,
      )
    )
      return
    if (get().mode === 'walk') {
      e.preventDefault()
      step(e.code, e.type === 'keydown')
    }
  }
  const blur = () => {
    keys.clear()
    pointers.clear()
  }
  const reset = () => {
    interacted = false
    insideYaw = insideTilt = hoverX = hoverY = 0
    targetYaw = 0
    targetTilt = -0.158
    zoom = 1
    hold = performance.now() + 3600
    draw = true
    px = get().floor === 1 ? 1.58 : -1.17
    pz = get().floor === 1 ? 1.59 : 2.18
    lookX = get().floor ? 0 : -0.16
    lookY = -0.18
    keys.clear()
  }
  const scale = (v: number) => {
    interacted = true
    zoom = clamp(zoom * v, 0.65, 2.1)
    draw = true
  }
  const turn = (v: number) => {
    interacted = true
    targetYaw += v
    hold = performance.now() + 4500
    draw = true
  }
  let moved = 0
  const span = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved = 0
    draw = true
  }
  const move = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId)
    if (!p) {
      if (e.pointerType === 'mouse' && !reduced.matches) {
        hoverX = e.offsetX / canvas.clientWidth - 0.5
        hoverY = e.offsetY / canvas.clientHeight - 0.5
        draw = true
      }
      return
    }
    const old = pointers.size === 2 ? span() : 0,
      dx = e.clientX - p[0],
      dy = e.clientY - p[1]
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved += Math.abs(dx) + Math.abs(dy)
    if (old) {
      scale(span() / old)
      return
    }
    if (get().mode === 'walk') {
      lookX -= dx * 0.006
      lookY = clamp(lookY - dy * 0.005, -1.37, 1.37)
    } else if (progress > 0.85) {
      insideYaw -= dx * 0.005
      insideTilt = clamp(insideTilt - dy * 0.004, -1, 1)
    } else {
      turn(-dx * 0.008)
      targetTilt = clamp(targetTilt + dy * 0.005, -0.75, 1.12)
    }
    draw = true
  }
  const up = (e: PointerEvent) => {
    if (moved < 6 && e.type === 'pointerup' && get().mode === 'items') toggle()
    pointers.delete(e.pointerId)
  }
  const wheel = (e: WheelEvent) => {
    if (get().hero && !e.ctrlKey && !e.shiftKey) return
    e.preventDefault()
    scale(Math.exp(-e.deltaY * 0.001))
  }
  const focusOut = () => {
    hoverX = hoverY = 0
    draw = true
  }
  const abort = new AbortController(),
    signal = abort.signal
  canvas.addEventListener('pointerdown', down, { signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener('pointerup', up, { signal })
  canvas.addEventListener('pointercancel', up, { signal })
  canvas.addEventListener('pointerleave', focusOut, { signal })
  canvas.addEventListener('wheel', wheel, { passive: false, signal })
  canvas.addEventListener('webglcontextlost', failed, { signal })
  if (!get().hero) {
    window.addEventListener('keydown', key, { signal })
    window.addEventListener('keyup', key, { signal })
  }
  window.addEventListener('blur', blur, { signal })
  const scroll = () => {
    draw = true
  }
  window.addEventListener('scroll', scroll, { passive: true, signal })
  const cam = new T.Vector3(),
    aim = new T.Vector3(),
    to = new T.Vector3(),
    at = new T.Vector3()
  const animate = (now: number) => {
    try {
      tick(now)
    } catch (error) {
      cancelAnimationFrame(token)
      console.error(error)
      failed()
    }
  }
  const tick = (now: number) => {
    if (removed) return
    token = requestAnimationFrame(animate)
    const o = get(),
      reducedMotion = reduced.matches,
      walk = o.mode === 'walk'
    const signature = [o.mode, o.floor, o.paused, o.night, o.changed].join()
    if (signature !== previous) {
      if (!previous.startsWith(o.mode + ',' + o.floor)) reset()
      previous = signature
      draw = true
    }
    if (!active || document.hidden || o.paused) return
    const coast =
      walk && (Math.abs(zoom - distance) > 0.001 || split > 0.001 || night > 0.001 || fade > 0.001)
    if (!draw && !keys.size && !coast && (reducedMotion || walk)) return
    const story = o.hero ? Number(canvas.dataset.scroll || 0) : 0
    if (software && o.hero && !interacted && story < 0.006) {
      if (showModel) {
        ready(false)
        showModel = false
      }
      first = true
      progress = 0
      targetYaw = yaw = 0
      split = fade = 0
      distance = zoom
      tilt = targetTilt
      draw = false
      return
    }
    const gap = now - last
    if (gap < (software ? 55 : compact ? 32 : 16)) return
    last = now
    const dt = Math.min(0.06, gap * 0.001),
      k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7)
    if (!reducedMotion) elapsed += dt
    if (frames++ === 35 && elapsed > 1.8 && ratio > 1) {
      ratio = 1
      resize()
    }
    draw = false
    const mix = (a: number, b: number) => a + (b - a) * k
    progress = mix(progress, story)
    const p = progress
    const exploded = o.mode === 'floors' ? 1 : smooth(p, 0.19, 0.44) * (1 - smooth(p, 0.78, 0.98))
    split = mix(split, exploded)
    fade = mix(fade, o.mode === 'xray' ? 1 : smooth(p, 0.41, 0.62))
    night = mix(night, +o.night)
    const approach = smooth(p, 0.59, 1),
      enter = smooth(p, 0.74, 1)
    if (!first && now > hold && !pointers.size && !reducedMotion && !walk && p < 0.1) {
      if (o.hero && !interacted) targetYaw = 0.33 * Math.sin((now - hold) * 0.000135)
      else targetYaw += dt * (o.hero ? 0.023 : 0.085)
    }
    yaw = mix(yaw, targetYaw + hoverX * 0.14)
    tilt = mix(tilt, targetTilt + hoverY * 0.083)
    distance = mix(distance, zoom)
    lower.position.y = -2.2 - split * 0.86
    upper.position.y = split * 0.48
    cover.position.y = split * 1.52
    root.position.y = walk ? 0 : Math.sin(elapsed * 1.07) * 0.056 * (1 - approach)
    if (replacement) {
      replacement.visible = p < 0.04
      root.visible = !replacement.visible
      replacement.position.y = replacement.userData.centerY + root.position.y
    }
    glass.opacity = (1 - fade) * (walk ? 0.105 : 0.38)
    glass.visible = fade < 0.985
    screen.opacity = 1 - 0.92 * fade * (1 - enter)
    frame.visible = fade < 0.82 || enter > 0.78
    screen.depthWrite = screen.opacity > 0.9
    scene.environmentIntensity = 0.39 - 0.34 * night
    hemi.intensity = 1.48 - night * 1.27
    sun.intensity = 1.55 - night * 1.45
    rim.intensity = 1.6 - night * 1.12
    lamp.intensity = (o.changed ? 1.4 : 3.85) + night * 1.8
    upLight.intensity = 4.4 + night
    pillow.color.copy(o.changed ? new T.Color('#da7441') : original)
    scene.overrideMaterial = o.mode === 'drawing' ? wire : null
    const fov = walk ? 70 / distance : 20 + enter * (63 / distance - 20)
    camera.fov = fov
    camera.updateProjectionMatrix()
    if (walk) {
      const f =
        Number(keys.has('KeyW') || keys.has('ArrowUp')) -
        Number(keys.has('KeyS') || keys.has('ArrowDown'))
      const r =
        Number(keys.has('KeyD') || keys.has('ArrowRight')) -
        Number(keys.has('KeyA') || keys.has('ArrowLeft'))
      const dx = (r * Math.cos(lookX) - f * Math.sin(lookX)) * dt * 1.48,
        dz = (-r * Math.sin(lookX) - f * Math.cos(lookX)) * dt * 1.48
      const x = px + dx,
        z = pz + dz
      if (
        o.floor === 1
          ? Math.pow((x - 1.6) / 2, 2) + (z / 1.94) ** 2 < 1
          : (x / 3.82) ** 2 + (z / 2.5) ** 2 < 1 && (z > -0.95 || Math.abs(x) > 1.94)
      ) {
        px = x
        pz = z
      }
      cam.set(px, o.floor ? 1.13 : -1.08, pz)
      camera.position.copy(cam)
      camera.rotation.order = 'YXZ'
      camera.rotation.set(lookY, lookX, 0)
    } else {
      const a = (((yaw % (2 * Math.PI)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI,
        direction = a * (1 - approach),
        b = tilt * (1 - approach) + split * 0.25
      const size = Math.max(7.98, 13.07 / camera.aspect)
      const radius =
        (((size / (2 * Math.tan(Math.PI / 18))) * 1) / distance) *
        (1 - 0.12 * smooth(p, 0, 0.2) + 0.49 * split)
      at.set(0, split * 0.21, 0)
      to.set(
        Math.sin(direction) * Math.cos(b),
        Math.sin(b),
        Math.cos(direction) * Math.cos(b),
      ).multiplyScalar(radius)
      if (approach > 0) {
        const x = o.floor ? 1.86 : -1.29,
          y = o.floor ? upper.position.y + 1 : lower.position.y + 1
        const viewDistance = o.floor ? 1.9 : 2.44
        const gaze = new T.Vector3(0, 0, -viewDistance).applyEuler(
          new T.Euler(insideTilt - 0.11, insideYaw, 0, 'YXZ'),
        )
        at.lerp(gaze.add(new T.Vector3(x, y, viewDistance)), approach)
        to.lerp(new T.Vector3(x, y, viewDistance), approach)
      }
      if (first || reducedMotion) {
        cam.copy(to)
        aim.copy(at)
      }
      cam.lerp(to, k)
      aim.lerp(at, k)
      camera.position.copy(cam)
      camera.lookAt(aim)
    }
    scene.background = walk || approach > 0.91 ? sky : null
    scene.backgroundIntensity = 1 - night * 0.86
    renderer.render(scene, camera)
    if (first) {
      first = false
      ready(true)
      showModel = true
    }
  }
  token = requestAnimationFrame(animate)
  return {
    reset,
    turn,
    scale,
    step,
    dispose: () => {
      removed = true
      abort.abort()
      cancelAnimationFrame(token)
      observer.disconnect()
      io.disconnect()
      release(scene)
      wire.dispose()
      sky.dispose()
      renderer.dispose()
    },
  }
}
