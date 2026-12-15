import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const { cos, sin, PI } = Math,
  tau = 2 * PI
type Pt = [number, number, number]
type Group = T.Object3D
const paint = (color: string, roughness = 0.42, metalness = 0.1) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
function add(g: Group, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  g.add(m)
  return m
}
function line(g: Group, a: Pt, b: Pt, r: number, m: T.Material) {
  const v = new T.Vector3(...a),
    d = new T.Vector3(...b).sub(v)
  const l = add(g, new T.CylinderGeometry(r * 0.78, r, d.length(), 7), m)
  l.position.copy(v.addScaledVector(d, 0.5))
  l.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
}
function strip(
  g: Group,
  mat: T.Material,
  cols: number,
  rows: number,
  point: (u: number, v: number) => Pt,
) {
  const pos = [],
    idx = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      pos.push(...point(i / cols, j / rows))
      const a = j * (cols + 1) + i,
        b = a + cols + 1
      if (i < cols && j < rows) idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return add(g, geo, mat)
}
// Batch static geometry independently for each movable storey.
function batch(g: T.Group) {
  const buckets = new Map<T.Material, T.Mesh[]>()
  for (const m of g.children)
    if (m instanceof T.Mesh && !(m instanceof T.InstancedMesh) && !m.material.transparent) {
      if (!buckets.has(m.material)) buckets.set(m.material, [])
      buckets.get(m.material)!.push(m)
    }
  buckets.forEach((list, mat) => {
    if (list.length < 2) return
    const pieces = list.map((m) => {
      m.updateMatrix()
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
      geo.deleteAttribute('uv')
      geo.applyMatrix4(m.matrix)
      g.remove(m)
      return geo
    })
    add(g, mergeGeometries(pieces), mat)
  })
}
function contact() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!,
    grad = ctx.createRadialGradient(64, 64, 5, 64, 64, 64)
  grad.addColorStop(0, 'rgba(24,22,34,.76)')
  grad.addColorStop(0.58, 'rgba(30,31,43,.4)')
  grad.addColorStop(1, 'rgba(32,34,40,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })
}
export function villa(project: number) {
  const root = new T.Group(),
    lower = new T.Group(),
    upper = new T.Group(),
    cover = new T.Group()
  root.add(lower, upper, cover)
  const shell = paint('#f9fbff', 0.23, 0.17),
    stone = paint('#e4dad0'),
    frame = paint('#536375', 0.23, 0.55)
  const wood = paint('#97735b'),
    fabric = paint('#faf3ed', 0.85),
    pillow = paint(['#b9d1da', '#d6ae88', '#9aafa0', '#98bed0', '#6c8899', '#76daf5'][project])
  const chrome = paint('#adbfc8', 0.18, 0.85),
    shadow = contact()
  const glass = new T.MeshPhysicalMaterial({
    color: '#a1cce1',
    metalness: 0.26,
    roughness: 0.08,
    transparent: true,
    depthWrite: false,
    opacity: 0.32,
    side: T.DoubleSide,
    envMapIntensity: 1.55,
  })
  const screen = paint('#f0e2d3')
  screen.transparent = true
  const glow = new T.MeshBasicMaterial({ color: '#fff4d9' }),
    ice = new T.MeshBasicMaterial({ color: '#e4ffff' })
  function ring(g: Group, x: number, y: number, z: number, r: number, m: T.Material, t = 0.023) {
    const o = add(g, new T.TorusGeometry(r, t, 8, 96), m, x, y, z)
    o.rotation.x = PI / 2
    return o
  }
  function disk(
    g: Group,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    m: T.Material,
    ratio = 1,
  ) {
    const o = add(g, new T.CylinderGeometry(r, r * 0.97, h, 48), m, x, y, z)
    o.scale.z = ratio
    return o
  }
  function shade(g: Group, x: number, z: number, w: number, d: number) {
    const o = add(g, new T.PlaneGeometry(w, d), shadow, x, 0.013, z)
    o.rotation.x = -PI / 2
  }
  function box(
    g: Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material,
    r = 0.045,
  ) {
    return add(g, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
  }
  // Each cross section controls the radius, height, lateral offset and swept tip of a deck.
  function deck(g: Group, profiles: number[][]) {
    strip(g, shell, 112, profiles.length - 1, (u, v) => {
      const [w, h, d, x = 0, lift = 0] = profiles[Math.round(v * (profiles.length - 1))],
        a = tau * u
      return [x + w * cos(a), h + lift * Math.max(0, cos(a)) ** 3, d * sin(a)]
    })
  }
  deck(lower, [
    [0.001, -0.84, 0.001, -0.35],
    [1.6, -0.84, 1.52, -0.35],
    [2.5, -0.69, 1.93, -0.3],
    [3.3, -0.48, 2.4, -0.17, 0.23],
    [3.94, -0.32, 2.67, 0.04, 0.62],
    [4.56, -0.27, 2.88, 0.28, 1],
    [4.68, -0.22, 2.94, 0.28, 1],
    [4.7, -0.14, 2.96, 0.28, 1],
    [4.69, -0.04, 2.95, 0.28, 1],
    [4.62, 0, 2.91, 0.28, 1],
    [4.35, 0, 2.78, 0.11, 0.74],
    [4.12, 0, 2.7, 0, 0.2],
    [0.001, 0, 0.001],
  ])
  deck(upper, [
    [0.001, -0.34, 0.001],
    [4, -0.34, 2.8],
    [4.45, -0.35, 3.04],
    [4.97, -0.39, 3.19],
    [5.7, -0.32, 3.52],
    [6.06, -0.21, 3.62],
    [6.13, -0.14, 3.64],
    [6.11, -0.085, 3.63],
    [6.01, -0.035, 3.6],
    [5.75, 0, 3.52],
    [0.001, 0, 0.001],
  ])
  disk(lower, 0, 0.002, 0, 3.85, 0.008, stone, 0.68)
  disk(upper, 1.25, 0.002, 0, 3.34, 0.008, stone, 0.73)
  const turbine = ring(lower, -0.35, -0.88, 0, 1.47, ice, 0.052)
  const halo = new T.MeshBasicMaterial({
    color: '#3bddff',
    transparent: true,
    opacity: 0.22,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  for (const size of [0.08, 0.12, 0.17]) ring(lower, -0.35, -0.88, 0, 1.47, halo, size)
  const blue = new T.PointLight(0x20e5ff, 5, 3)
  blue.position.set(-0.35, -1.23, 0.2)
  lower.add(blue)
  const baseWindow = (u: number, v: number): Pt => [
    cos(u * tau) * (3.97 + 0.39 * v),
    1.86 * v,
    (2.68 + 0.21 * v) * sin(u * tau),
  ]
  strip(lower, glass, 96, 6, baseWindow)
  for (let i = 0; i < 42; i++) line(lower, baseWindow(i / 42, 0), baseWindow(i / 42, 1), 0.015, frame)
  strip(upper, glass, 84, 1, (u, v) => [5.72 * cos(u * tau), v * 0.51, 3.42 * sin(u * tau)])
  const rail = ring(upper, 0, 0.51, 0, 5.72, chrome, 0.012)
  rail.scale.y = 0.598
  // Continuous asymmetrical roof swept around the upper salon.
  const arch = (u: number, v: number): Pt => {
    const a = u * tau,
      s = sin(a),
      c = cos(a),
      edge = Math.abs(v * 2 - 1)
    const h = 3.12 * (s > 0 ? s * (0.85 + 0.28 * c) : s * 0.044)
    return [
      1.01 + 3.78 * c + 1.23 * s + 0.26 * c * edge,
      h + 0.11 - 0.31 * edge ** 3 * Math.max(0, s),
      (v * 2 - 1) * (2.18 + 0.45 * s) * (1 - 0.18 * c * c),
    ]
  }
  strip(cover, shell, 144, 36, (u, v) => arch(u * 0.5, v))
  // Hollow out the profile by forming the underside as a separate vaulted surface.
  const inner = (u: number, v: number): Pt => {
    const [x, y, z] = arch(u, v)
    return [x - 0.34 * cos(tau * u), y - 0.22, z]
  }
  strip(cover, shell, 144, 28, (u, v) => inner(u * 0.5, v))
  for (const edge of [0, 1])
    strip(cover, shell, 144, 8, (u, v) => {
      const a = arch(u * 0.5, edge),
        b = inner(u * 0.5, edge)
      return [
        a[0] * (1 - v) + v * b[0],
        a[1] * (1 - v) + v * b[1],
        a[2] + (edge ? 1 : -1) * 0.105 * sin(v * PI),
      ]
    })
  const topGlass = (u: number, v: number): Pt => {
    const a = u * tau,
      c = cos(a),
      x = 1.43 + 3.08 * c
    let lo = 0,
      hi = 0.5
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2
      if (inner(m, 0.5)[0] > x) lo = m
      else hi = m
    }
    const z = 2.11 * sin(a),
      h = inner(hi, 0.5 + z / 5)[1]
    return [x, v * Math.max(0.2, h), z]
  }
  strip(upper, glass, 96, 2, topGlass)
  for (let i = 0; i < 30; i++) line(upper, topGlass(i / 30, 0), topGlass(i / 30, 1), 0.016, frame)
  let seed = 381
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function tree(g: Group, x: number, z: number, size: number) {
    const pos = (a: number, h: number, b: number): Pt => [x + a * size, h * size, z + b * size]
    shade(g, x, z, size, size * 0.74)
    disk(g, x, 0.095 * size, z, 0.3 * size, 0.19 * size, stone)
    disk(g, x, 0.19 * size, z, 0.254 * size, 0.01, wood)
    line(g, pos(0, 0.1, 0), pos(-0.04, 0.93, 0), 0.039 * size, wood)
    const leaf = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ roughness: 0.88 }),
      1152,
    )
    const o = new T.Object3D()
    for (let i = 0; i < 24; i++) {
      const a = rand() * tau,
        r = 0.49 * Math.sqrt(rand()),
        xx = r * cos(a),
        zz = r * sin(a),
        y = 1.32 - 0.55 * r + rand() * 0.16
      line(g, pos(-0.026, 0.49 + rand() * 0.34, 0), pos(xx, y, zz), 0.013 * size, wood)
      for (let j = 0; j < 48; j++) {
        o.position.set(
          ...pos(xx + (rand() - 0.5) * 0.37, y + (rand() - 0.5) * 0.215, zz + (rand() - 0.5) * 0.35),
        )
        o.scale.set(0.05 * size, 0.014 * size, 0.024 * size)
        o.rotation.set(rand() * 2, rand() * 6, rand() * 2)
        o.updateMatrix()
        leaf.setMatrixAt(i * 48 + j, o.matrix)
        leaf.setColorAt(
          i * 48 + j,
          new T.Color().setHSL(0.19 + rand() * 0.07, 0.23 + rand() * 0.17, 0.19 + rand() * 0.31),
        )
      }
    }
    g.add(leaf)
  }
  tree(upper, -3.55, 0.65, 0.82)
  tree(upper, 2.96, 0.98, 1.08)
  tree(lower, project === 3 ? 2.45 : -0.02, 1.78, 1.04)
  function sofa(g: Group, x: number, z: number, w: number) {
    shade(g, x, z, w * 1.6, 1.65)
    box(g, x, 0.105, z, w, 0.16, 0.68, wood)
    box(g, x, 0.22, z, w + 0.055, 0.235, 0.77, fabric, 0.102)
    box(g, x, 0.4, z - 0.277, w, 0.47, 0.23, fabric, 0.099).rotation.x = -0.14
    for (let side of [-1, 1]) {
      box(g, x + side * (w / 2 - 0.078), 0.34, z, 0.19, 0.32, 0.72, fabric, 0.075)
      const p = box(
        g,
        x + side * (w / 2 - 0.33),
        0.47,
        z - 0.057,
        0.36,
        0.33,
        0.15,
        side === 1 ? pillow : stone,
        0.072,
      )
      p.rotation.set(-0.25, 0.16, side * 0.26)
    }
  }
  function sculpture(g: Group, x: number, z: number, y = 0.96) {
    disk(g, x, 0.22, z, 0.42, 0.44, stone)
    ring(g, x, 0.44, z, 0.39, ice)
    return add(g, new T.TorusKnotGeometry(0.34, 0.085, 104, 10, 2, 3), chrome, x, y, z)
  }
  sofa(upper, 1.39, 0.51, 1.68)
  ring(upper, 1.94, 1.98, 0.12, 0.72, glow)
  for (const x of [1.32, 2.56]) line(upper, [x, 1.98, 0.12], [x, 2.4, 0.12], 0.007, chrome)
  shade(upper, 1.38, 1.24, 1.2, 0.7)
  disk(upper, 1.38, 0.12, 1.23, 0.37, 0.22, stone, 0.59)
  disk(upper, 1.38, 0.25, 1.23, 0.39, 0.044, wood, 0.61)
  disk(upper, 1.38, 0.335, 1.23, 0.086, 0.14, pillow)
  box(upper, 1.78, 0.82, -1.47, 2.5, 1.64, 0.15, screen)
  for (let i = 0; i < 24; i++)
    box(upper, 0.66 + i * 0.035, 0.82, -1.38, 0.016, 1.64, 0.046, wood, 0.005)
  box(upper, 2.25, 1.15, -1.37, 1.19, 0.84, 0.055, pillow)
  for (const [x, z, r] of [
    [-1.6, 0.1, 1.21],
    [1.68, 0.37, 0.87],
    [0, 0, 2.49],
  ])
    ring(lower, x, 1.82, z, r, glow, 0.018)
  box(lower, 0.04, 0.92, -1.34, 3.36, 1.84, 0.24, screen, 0.12)
  for (let i = 0; i < 19; i++)
    box(lower, -1.57 + i * 0.052, 0.92, -1.197, 0.025, 1.81, 0.056, wood, 0.008)
  const art = box(lower, 0.48, 1.04, -1.188, 1.24, 0.79, 0.05, pillow)
  ring(lower, 0.48, 1.04, -1.144, 0.266, glow, 0.009).rotation.x = 0
  if (project === 3 || project === 5) {
    for (const x of [-2.26, 0, 2.26]) {
      const s = sculpture(lower, x, 0)
      if (project === 5) {
        s.material = ice
        box(lower, x, 0.87, 0, 1.08, 1.73, 1.04, glass)
      }
    }
  } else if (project === 4) {
    for (const x of [-1.6, 1.6]) {
      box(lower, x, 0.63, 0, 1.86, 0.08, 0.72, wood)
      for (const a of [-0.6, 0.6]) {
        box(lower, x + a, 0.3, 0, 0.1, 0.6, 0.51, frame)
        box(lower, x + a, 0.84, 0, 0.54, 0.36, 0.04, chrome)
        box(lower, x + a, 0.35, -0.51, 0.47, 0.67, 0.41, pillow)
      }
    }
  } else if (project === 2) {
    box(lower, 0, 0.43, 0.15, 3, 0.83, 0.68, wood, 0.18)
    box(lower, 0, 0.86, 0.15, 3.15, 0.06, 0.72, stone)
    for (const x of [-2.44, 2.44]) disk(lower, x, 0.91, -0.6, 0.17, 1.82, chrome)
  } else {
    sofa(lower, -1.71, 0.76, project === 1 ? 2.37 : 1.94)
    sofa(lower, 1.7, 0.34, 1.8)
    for (const x of [-1.62, 1.55]) {
      shade(lower, x, 1.4, 1.64, 0.85)
      disk(lower, x, 0.15, 1.42, 0.39, 0.27, stone, 0.67)
      disk(lower, x, 0.286, 1.42, 0.46, 0.035, wood, 0.72)
      disk(lower, x, 0.35, 1.42, 0.096, 0.104, fabric)
    }
  }
  const lamp = new T.PointLight(0xffcf97, 4.2, 5)
  lamp.position.set(0.5, 1.49, -0.41)
  lower.add(lamp)
  const upLight = new T.PointLight(0xffcf9a, 4.8, 5)
  upLight.position.set(1.7, 1.79, -0.29)
  upper.add(upLight)
  for (const g of [upper, lower, cover]) batch(g)
  return { root, lower, upper, cover, turbine, glass, screen, frame, art, lamp, upLight, pillow, blue }
}
